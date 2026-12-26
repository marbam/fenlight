(function (FL) {
    'use strict';

    // Input, match flow and menus. FL.game is exposed for the console and the test.
    const params = new URLSearchParams(location.search);
    const urlSeed = params.has('seed') ? +params.get('seed') : null;
    const $ = (id) => document.getElementById(id);
    const SHARES = [0.25, 0.5, 1];

    const G = FL.game = {
        sim: null, brains: [], setup: null, ended: false, paused: false, speed: 1,
        share: FL.store.get('share', 0.5),
        ui: { sel: [], pointer: null, hover: null },
    };
    let down = null;

    // ---------- match flow ----------

    /** setup: { level: index } or { skirmish: { rivals, skill, n } } */
    G.start = function (setup) {
        let opts, rivals, name, hint = '';
        if (setup.level !== undefined) {
            const L = FL.LEVELS[setup.level];
            opts = { seed: FL.levelSeed(setup.level), rivals: L.rivals.length, n: L.n, neutral: L.neutral, centre: !!L.centre };
            rivals = L.rivals;
            name = `${setup.level + 1}. ${L.name}`;
            hint = L.hint || '';
        } else {
            const k = setup.skirmish;
            const seed = urlSeed !== null ? urlSeed : (Math.random() * 1e9) >>> 0;
            opts = { seed, rivals: k.rivals, n: k.n, neutral: 1, centre: seed % 2 === 0 };
            rivals = new Array(k.rivals).fill(k.skill);
            name = `Skirmish · ${FL.BRAINS[k.skill].name}`;
        }
        G.setup = setup;
        G.sim = FL.createMatch(opts);
        if (urlSeed !== null) G.sim.rng = FL.rng(urlSeed);
        G.brains = rivals.map((r, i) => FL.brain(G.sim, i + 2, r));
        G.ui.sel = [];
        G.ui.hover = null;
        G.ended = G.paused = false;
        G.speed = 1;
        FL.render.prepare(G.sim, opts.seed);
        $('name').textContent = name;
        $('hint').textContent = hint;
        $('hint').hidden = !hint;
        $('menu').hidden = $('result').hidden = true;
        $('hud').hidden = false;
        syncButtons();
    };

    G.stepOnce = function () {
        const sim = G.sim;
        for (const b of G.brains) FL.think(sim, b);
        FL.step(sim);
        if (sim.events.length) {
            FL.render.events(sim.events);
            FL.sound.events(sim.events, sim.human);
            if (sim.events.some((e) => e.type === 'send' && e.owner === sim.human)) $('hint').hidden = true;
            sim.events = [];
        }
    };

    function end() {
        G.ended = true;
        const won = G.sim.winner === G.sim.human;
        if (won && G.setup.level !== undefined) {
            const done = FL.store.get('done', []);
            if (!done.includes(G.setup.level)) done.push(G.setup.level);
            FL.store.set('done', done);
            FL.store.set('unlocked', Math.max(FL.store.get('unlocked', 0), G.setup.level + 1));
        }
        FL.sound.result(won);
        const secs = Math.round(G.sim.tick / FL.TPS);
        const next = won && G.setup.level !== undefined && G.setup.level + 1 < FL.LEVELS.length;
        setTimeout(() => showResult(won ? 'The fen is yours' : 'Your lights went out',
            `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`,
            [next && ['Next level', () => G.start({ level: G.setup.level + 1 })],
                [won ? 'Play again' : 'Try again', () => G.start(G.setup)],
                ['Menu', showMenu]]), 900);
    }

    function showResult(title, sub, buttons) {
        $('rtitle').textContent = title;
        $('rsub').textContent = sub;
        const box = $('rbuttons');
        box.innerHTML = '';
        buttons.filter(Boolean).forEach(([label, fn], i) => {
            const b = document.createElement('button');
            b.textContent = label;
            if (i === 0) b.className = 'primary';
            b.onclick = () => { FL.sound.unlock(); fn(); };
            box.appendChild(b);
        });
        $('result').hidden = false;
    }

    function setPaused(p) {
        if (!G.sim || G.ended) return;
        G.paused = p;
        if (p) showResult('Paused', '', [['Resume', () => setPaused(false)], ['Restart', () => G.start(G.setup)], ['Menu', showMenu]]);
        else $('result').hidden = true;
        syncButtons();
    }

    // ---------- menu ----------

    function showMenu() {
        G.paused = true;
        $('result').hidden = true;
        $('hud').hidden = true;
        $('hint').hidden = true;
        const grid = $('levels'), unlocked = FL.store.get('unlocked', 0), done = FL.store.get('done', []);
        grid.innerHTML = '';
        FL.LEVELS.forEach((L, i) => {
            const b = document.createElement('button');
            b.className = 'level' + (done.includes(i) ? ' done' : '');
            b.innerHTML = `<b>${i + 1}</b><span>${L.name}</span>`;
            b.title = `${L.rivals.length} rival${L.rivals.length > 1 ? 's' : ''}: ${L.rivals.map((r) => FL.BRAINS[r].name).join(', ')}`;
            b.disabled = i > unlocked;
            b.onclick = () => { FL.sound.unlock(); G.start({ level: i }); };
            grid.appendChild(b);
        });
        $('menu').hidden = false;
    }
    G.showMenu = showMenu;

    $('skirmish').onclick = () => {
        FL.sound.unlock();
        G.start({ skirmish: { rivals: +$('srivals').value, skill: $('sskill').value, n: +$('ssize').value } });
    };

    // ---------- HUD ----------

    function syncButtons() {
        $('share').textContent = G.share === 1 ? 'All' : Math.round(G.share * 100) + '%';
        $('speed').textContent = G.speed + '×';
        $('pause').textContent = G.paused ? '▶' : '❚❚';
        $('mute').textContent = FL.sound.muted ? '♪̸' : '♪';
        $('mute').classList.toggle('off', FL.sound.muted);
    }
    function cycleShare() {
        G.share = SHARES[(SHARES.indexOf(G.share) + 1) % SHARES.length] || 0.5;
        FL.store.set('share', G.share);
        syncButtons();
    }
    $('share').onclick = cycleShare;
    $('speed').onclick = () => { G.speed = G.speed === 1 ? 2 : 1; syncButtons(); };
    $('pause').onclick = () => setPaused(!G.paused);
    $('mute').onclick = () => { FL.sound.unlock(); FL.sound.toggle(); syncButtons(); };
    $('menubtn').onclick = showMenu;

    function drawBar() {
        const s = FL.strength(G.sim), total = s.slice(1).reduce((a, b) => a + b, 0) || 1;
        const bar = $('bar');
        if (bar.children.length !== G.sim.owners) {
            bar.innerHTML = '';
            for (let o = 1; o <= G.sim.owners; o++) {
                const d = document.createElement('div');
                d.style.background = FL.COLORS[o];
                bar.appendChild(d);
            }
        }
        for (let o = 1; o <= G.sim.owners; o++) bar.children[o - 1].style.flexGrow = s[o] / total;
    }

    // ---------- input ----------

    const cv = $('board');
    const human = () => G.sim.human;
    function nodeAt(p, slack) {
        let best = null, bd = Infinity;
        for (const n of G.sim.nodes) {
            const d = Math.hypot(n.x - p.x, n.y - p.y) - n.r;
            if (d <= slack && d < bd) { best = n; bd = d; }
        }
        return best;
    }
    const live = () => G.sim && !G.sim.over && !G.paused;

    cv.addEventListener('pointerdown', (e) => {
        FL.sound.unlock();
        if (!live()) return;
        cv.setPointerCapture(e.pointerId);
        const p = FL.render.toWorld(e.clientX, e.clientY), n = nodeAt(p, 10);
        down = { x: e.clientX, y: e.clientY, moved: false, start: n, prev: G.ui.sel.slice() };
        if (n && n.owner === human() && !G.ui.sel.includes(n)) G.ui.sel = [n];
        G.ui.pointer = p;
    });

    cv.addEventListener('pointermove', (e) => {
        if (!G.sim) return;
        const p = FL.render.toWorld(e.clientX, e.clientY);
        G.ui.pointer = p;
        if (down) {
            if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
            // Dragging from your own lantern gathers more of your lanterns on the way.
            if (down.moved && down.start && down.start.owner === human()) {
                const n = nodeAt(p, 2);
                if (n && n.owner === human() && !G.ui.sel.includes(n)) G.ui.sel.push(n);
            }
        }
        G.ui.hover = G.ui.sel.length ? nodeAt(p, 14) : null;
    });

    cv.addEventListener('pointerup', (e) => {
        if (!down) return;
        const d = down;
        down = null;
        if (!live()) return;
        const p = FL.render.toWorld(e.clientX, e.clientY);
        if (d.moved) {
            const target = nodeAt(p, 14);
            const from = G.ui.sel.filter((s) => s !== target);
            if (target && from.length) FL.sendShare(G.sim, from, target, G.share);
            G.ui.sel = [];
        } else {
            // Taps: tap your lantern to select it, then tap where to send.
            const n = d.start, prev = d.prev;
            if (!n) G.ui.sel = [];
            else if (prev.length && !prev.includes(n)) { FL.sendShare(G.sim, prev, n, G.share); G.ui.sel = []; }
            else if (prev.includes(n)) G.ui.sel = prev.filter((s) => s !== n);
            else G.ui.sel = n.owner === human() ? [n] : [];
        }
        G.ui.hover = null;
        if (e.pointerType !== 'mouse') G.ui.pointer = null;
    });

    cv.addEventListener('pointercancel', () => { down = null; G.ui.sel = []; G.ui.pointer = null; });
    cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !down) G.ui.pointer = null; });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
        if (!G.sim || !$('menu').hidden) return;
        if (e.key === ' ' || e.key === 'p') { e.preventDefault(); setPaused(!G.paused); }
        else if (e.key === 'Escape') { if (G.ui.sel.length) G.ui.sel = []; else setPaused(!G.paused); }
        else if (e.key === 's') cycleShare();
        else if (e.key === 'f') { G.speed = G.speed === 1 ? 2 : 1; syncButtons(); }
    });

    window.addEventListener('resize', () => FL.render.resize());

    // ---------- loop ----------

    let acc = 0, last = 0, frames = 0;
    function frame(t) {
        const dt = Math.min(100, t - (last || t));
        last = t;
        if (G.sim && !G.paused && !G.sim.over) {
            acc += dt * G.speed;
            let n = 0;
            while (acc >= 1000 / FL.TPS && n < 12) { G.stepOnce(); acc -= 1000 / FL.TPS; n++; }
            if (n >= 12) acc = 0;
        } else acc = 0;
        if (G.sim) {
            if (G.sim.over && !G.ended) end();
            G.ui.sel = G.ui.sel.filter((n) => n.owner === G.sim.human);
            if (frames++ % 6 === 0) drawBar();
        }
        FL.render.draw(G.sim, G.ui, t);
        requestAnimationFrame(frame);
    }

    FL.render.init(cv);
    syncButtons();
    showMenu();
    requestAnimationFrame(frame);
})(globalThis.FL);
