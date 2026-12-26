(function (FL) {
    'use strict';

    // Draws the fen. The world is landscape; on a tall screen it is turned a quarter so the
    // player's side sits at the bottom, and text is turned back upright.
    const R = FL.render = {};
    const HUD = 52; // pixels kept free at the top for the DOM bar
    let cv, ctx, bg = null;
    let view = { s: 1, ox: 0, oy: 0, portrait: false, dpr: 1 };
    const sprites = [], glows = [];
    const fx = [];

    function sprite(color, size, inner) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d'), h = size / 2;
        const grad = g.createRadialGradient(h, h, 0, h, h, h);
        grad.addColorStop(0, '#fff');
        grad.addColorStop(inner, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        return c;
    }

    R.init = function (canvas) {
        cv = canvas;
        ctx = cv.getContext('2d');
        FL.COLORS.forEach((c, i) => { sprites[i] = sprite(c, 16, 0.25); glows[i] = sprite(c + '55', 128, 0.05); });
        R.resize();
    };

    R.resize = function () {
        const dpr = Math.min(2, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
        const portrait = h > w * 1.05;
        const ww = portrait ? FL.H : FL.W, wh = portrait ? FL.W : FL.H;
        const s = Math.min(w / ww, (h - HUD) / wh);
        view = { s, dpr, portrait, ox: (w - ww * s) / 2, oy: HUD + (h - HUD - wh * s) / 2 };
    };

    /** Screen (CSS pixels) to world. */
    R.toWorld = function (cx, cy) {
        const { s, ox, oy } = view;
        return view.portrait ? { x: FL.W - (cy - oy) / s, y: (cx - ox) / s } : { x: (cx - ox) / s, y: (cy - oy) / s };
    };

    /** World to screen (CSS pixels). */
    R.toScreen = function (x, y) {
        const { s, ox, oy } = view;
        return view.portrait ? { x: ox + y * s, y: oy + (FL.W - x) * s } : { x: ox + x * s, y: oy + y * s };
    };

    function toWorldTransform() {
        const { s, ox, oy, dpr } = view;
        if (view.portrait) ctx.setTransform(0, -s * dpr, s * dpr, 0, ox * dpr, (oy + FL.W * s) * dpr);
        else ctx.setTransform(s * dpr, 0, 0, s * dpr, ox * dpr, oy * dpr);
    }

    function label(text, x, y) {
        ctx.save();
        ctx.translate(x, y);
        if (view.portrait) ctx.rotate(Math.PI / 2);
        ctx.fillText(text, 0, 0);
        ctx.restore();
    }

    /** Paint the water, reeds and lily pads once per match. */
    R.prepare = function (sim, seed) {
        const k = 2;
        bg = document.createElement('canvas');
        bg.width = FL.W * k;
        bg.height = FL.H * k;
        const g = bg.getContext('2d');
        g.scale(k, k);
        const rng = FL.rng(seed * 13 + 1);
        const water = g.createRadialGradient(FL.W / 2, FL.H / 2, 40, FL.W / 2, FL.H / 2, FL.W * 0.62);
        water.addColorStop(0, '#11303a');
        water.addColorStop(1, '#071114');
        g.fillStyle = water;
        g.fillRect(0, 0, FL.W, FL.H);

        // Reflected stars and faint ripples.
        for (let i = 0; i < 140; i++) {
            g.fillStyle = `rgba(200,230,240,${0.05 + rng() * 0.12})`;
            g.fillRect(rng() * FL.W, rng() * FL.H, 1.2, 1.2);
        }
        g.lineWidth = 1;
        for (let i = 0; i < 26; i++) {
            const x = rng() * FL.W, y = rng() * FL.H, r = 20 + rng() * 70;
            g.strokeStyle = `rgba(140,200,210,${0.03 + rng() * 0.04})`;
            g.beginPath();
            g.ellipse(x, y, r, r * 0.3, 0, 0, Math.PI * 2);
            g.stroke();
        }

        // Reeds along the banks.
        for (let i = 0; i < 70; i++) {
            const edge = rng.int(4), t = rng();
            // edges: 0 top, 1 right, 2 bottom, 3 left
            const x = edge === 1 ? FL.W - rng() * 22 : edge === 3 ? rng() * 22 : t * FL.W;
            const y = edge === 0 ? rng() * 18 : edge === 2 ? FL.H - rng() * 18 : t * FL.H;
            const blades = 2 + rng.int(4);
            for (let b = 0; b < blades; b++) {
                const len = 14 + rng() * 30, lean = (rng() - 0.5) * 16;
                const up = edge === 2 ? -1 : edge === 0 ? 1 : (rng() < 0.5 ? -1 : 1);
                g.strokeStyle = rng() < 0.5 ? '#0e2a22' : '#14382c';
                g.lineWidth = 1.5 + rng();
                g.beginPath();
                g.moveTo(x + b * 3, y);
                g.quadraticCurveTo(x + b * 3 + lean * 0.3, y + up * len * 0.5, x + b * 3 + lean, y + up * len);
                g.stroke();
                if (rng() < 0.2) {
                    g.fillStyle = '#2a2016';
                    g.beginPath();
                    g.ellipse(x + b * 3 + lean, y + up * len, 2.2, 5, 0, 0, Math.PI * 2);
                    g.fill();
                }
            }
        }

        // A lily pad under every lantern.
        for (const n of sim.nodes) {
            const pr = n.r + 9, notch = rng() * Math.PI * 2;
            g.fillStyle = '#10332a';
            g.beginPath();
            g.moveTo(n.x, n.y);
            g.arc(n.x, n.y, pr, notch + 0.35, notch + Math.PI * 2 - 0.35);
            g.closePath();
            g.fill();
            g.strokeStyle = 'rgba(80,140,100,0.18)';
            g.lineWidth = 1;
            for (let v = 0; v < 7; v++) {
                const a = notch + 0.6 + v * (Math.PI * 2 - 1.2) / 6;
                g.beginPath();
                g.moveTo(n.x, n.y);
                g.lineTo(n.x + Math.cos(a) * pr * 0.9, n.y + Math.sin(a) * pr * 0.9);
                g.stroke();
            }
        }
        fx.length = 0;
    };

    /** Turn simulation events into short-lived effects. */
    R.events = function (events) {
        for (const e of events) {
            if (e.type === 'capture') fx.push({ kind: 'ring', x: e.node.x, y: e.node.y, r: e.node.r, color: FL.COLORS[e.to], age: 0, life: 40 });
            else if (e.type === 'clash' && fx.length < 300) fx.push({ kind: 'spark', x: e.x, y: e.y, age: 0, life: 14 });
        }
    };

    /** ui: { sel: [nodes], pointer: {x,y} | null, hover: node | null } */
    R.draw = function (sim, ui, time) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#071114';
        ctx.fillRect(0, 0, cv.width, cv.height);
        if (!sim) return;
        toWorldTransform();
        if (bg) ctx.drawImage(bg, 0, 0, FL.W, FL.H);

        // Lines from selected lanterns to the pointer.
        if (ui.sel.length && ui.pointer) {
            const end = ui.hover || ui.pointer;
            ctx.strokeStyle = FL.COLORS[sim.human] + 'aa';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 6]);
            ctx.lineDashOffset = -time * 0.03;
            for (const n of ui.sel) {
                if (n === ui.hover) continue;
                ctx.beginPath();
                ctx.moveTo(n.x, n.y);
                ctx.lineTo(end.x, end.y);
                ctx.stroke();
            }
            ctx.setLineDash([]);
        }

        // Fireflies.
        ctx.globalCompositeOperation = 'lighter';
        for (const m of sim.motes) {
            if (m.wait > 0) continue;
            const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy) || 1;
            const w = Math.sin(time * 0.006 + m.ph) * 1.8;
            ctx.drawImage(sprites[m.owner], m.x - dy / d * w - 5, m.y + dx / d * w - 5, 10, 10);
        }
        for (const f of fx) {
            if (f.kind !== 'spark') continue;
            const t = f.age / f.life;
            ctx.globalAlpha = 1 - t;
            ctx.drawImage(sprites[0], f.x - 6 - t * 4, f.y - 6 - t * 4, 12 + t * 8, 12 + t * 8);
        }
        ctx.globalAlpha = 1;

        // Lantern glows.
        for (const n of sim.nodes) {
            if (!n.owner) continue;
            const g = n.r * (2.3 + 0.5 * Math.min(1, n.count / n.cap)) * (1 + 0.04 * Math.sin(time * 0.003 + n.id));
            ctx.drawImage(glows[n.owner], n.x - g, n.y - g, g * 2, g * 2);
        }
        ctx.globalCompositeOperation = 'source-over';

        // Lanterns.
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const n of sim.nodes) {
            const col = FL.COLORS[n.owner];
            const body = ctx.createRadialGradient(n.x, n.y - n.r * 0.3, n.r * 0.1, n.x, n.y, n.r);
            body.addColorStop(0, n.owner ? col + 'cc' : '#3a4a52');
            body.addColorStop(1, n.owner ? col + '33' : '#1a252b');
            ctx.fillStyle = body;
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = n.owner ? col : '#56656e';
            ctx.stroke();
            if (n.owner) { // how full it is
                ctx.lineWidth = 3;
                ctx.strokeStyle = col;
                ctx.beginPath();
                ctx.arc(n.x, n.y, n.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, n.count / n.cap));
                ctx.stroke();
            }
            if (ui.sel.includes(n) || n === ui.hover) {
                ctx.strokeStyle = n === ui.hover && !ui.sel.includes(n) ? '#ffffffaa' : '#fff';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                ctx.lineDashOffset = time * 0.02;
                ctx.beginPath();
                ctx.arc(n.x, n.y, n.r + 10, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
            }
            ctx.fillStyle = n.owner ? '#fff' : '#b8c6cd';
            ctx.font = `600 ${Math.round(n.r * 0.78 + 4)}px system-ui, sans-serif`;
            label(String(Math.floor(n.count)), n.x, n.y + 1);
        }

        for (const f of fx) {
            if (f.kind !== 'ring') continue;
            const t = f.age / f.life;
            ctx.globalAlpha = 1 - t;
            ctx.strokeStyle = f.color;
            ctx.lineWidth = 3 * (1 - t) + 0.5;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r + 6 + t * 30, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        for (let i = fx.length - 1; i >= 0; i--) if (++fx[i].age >= fx[i].life) fx.splice(i, 1);
    };
})(globalThis.FL);
