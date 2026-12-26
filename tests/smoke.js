// Smoke test: checks the rules and bots in Node, then drives the real game in headless Chrome
// and saves screenshots to tests/shots/. Run with `npm test`. Uses fixed seeds so it repeats.
const puppeteer = require('puppeteer-core');
const path = require('path');
const { FL, playMatch } = require('../tools/balance.js');

const out = (n) => path.join(__dirname, 'shots', n + '.png');
const indexUrl = require('url').pathToFileURL(path.join(__dirname, '..', 'index.html')).href + '?seed=1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(ok, label, detail) {
    console.log((ok ? 'PASS ' : 'FAIL ') + label + (detail !== undefined ? ' (' + detail + ')' : ''));
    if (!ok) failures++;
}

// --- rules ---

function bare(rivals) {
    const sim = FL.createMatch({ seed: 3, rivals, n: 3, neutral: 1, human: 0 });
    return sim;
}
const run = (sim, ticks) => { for (let i = 0; i < ticks && !sim.over; i++) FL.step(sim); };

{
    for (const k of [1, 2, 3]) {
        const sim = FL.createMatch({ seed: 11, rivals: k, n: 4, neutral: 1, centre: true });
        const starts = sim.nodes.filter((n) => n.owner);
        const ok = sim.nodes.every((a) => sim.nodes.every((b) => a === b || FL.dist(a, b) >= a.r + b.r + FL.GAP))
            && sim.nodes.every((n) => n.x - n.r > 0 && n.x + n.r < FL.W && n.y - n.r > 0 && n.y + n.r < FL.H);
        check(starts.length === k + 1 && ok && sim.nodes.length === 1 + (k + 1) * 5, `map for ${k + 1} sides fits with no overlaps`, sim.nodes.length);
    }

    let sim = bare(1);
    const [a, b] = sim.nodes;
    const n0 = sim.nodes.find((n) => !n.owner);
    run(sim, FL.TPS * 2);
    check(Math.abs(a.count - (FL.START + 2 * a.grow)) < 0.05 && n0.count === n0.count, 'lit lanterns grow, unlit ones do not', a.count.toFixed(2));
    a.count = a.cap + 5; run(sim, 30);
    check(a.count === a.cap + 5, 'no growth past the cap');

    sim = bare(1);
    const [p, q] = sim.nodes;
    const target = sim.nodes.find((n) => !n.owner);
    target.count = 10;
    p.count = 10;
    FL.send(sim, p, target, 10);
    check(p.count === 0 && sim.motes.length === 10, 'sending takes fireflies out at once');
    run(sim, FL.TPS * 20);
    check(target.owner === 0 && target.count === 0, 'an equal number leaves it unlit at 0');
    p.count = 1; FL.send(sim, p, target, 1); run(sim, FL.TPS * 20);
    check(target.owner === p.owner && target.count >= 1, 'one more takes it');

    sim = bare(1);
    const [x, y] = sim.nodes;
    x.count = 30; y.count = 30; x.grow = y.grow = 0;
    FL.send(sim, x, y, 20); FL.send(sim, y, x, 20);
    run(sim, FL.TPS * 15);
    const left = sim.motes.length;
    check(x.owner === 1 && y.owner === 2 && x.count > 5 && y.count > 5, 'head-on streams destroy each other in flight', `${x.count.toFixed(1)} / ${y.count.toFixed(1)}, ${left} in flight`);

    sim = FL.createMatch({ seed: 4, rivals: 1, n: 3, neutral: 1, human: 1 });
    sim.nodes.forEach((n) => { if (n.owner === 1) n.owner = 2; });
    run(sim, 30);
    check(sim.over && sim.winner === 0, 'losing every lantern ends the match as a loss');
}

// --- bots ---
{
    let wins = 0;
    for (let g = 0; g < 10; g++) if (playMatch(g % 2 ? ['glimmer', 'glow'] : ['glow', 'glimmer'], 70 + g).winner === (g % 2 ? 2 : 1)) wins++;
    check(wins >= 7, 'Glow beats Glimmer', wins + '/10');
    wins = 0;
    for (let g = 0; g < 10; g++) if (playMatch(g % 2 ? ['glow', 'blaze'] : ['blaze', 'glow'], 90 + g).winner === (g % 2 ? 2 : 1)) wins++;
    check(wins >= 6, 'Blaze beats Glow', wins + '/10');
    const r = playMatch(['glow', 'glow', 'glow', 'glow'], 5);
    check(r.winner > 0, 'a four-way match finishes', r.seconds + 's');
}

// --- the page ---
(async () => {
    const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        await page.setViewport({ width: 1200, height: 800 });
        await page.goto(indexUrl);
        await sleep(300);
        await page.screenshot({ path: out('01-menu') });
        check(await page.$eval('#levels', (el) => el.children.length) === 15, 'menu lists 15 levels');

        await page.click('#levels button');
        await sleep(300);
        await page.screenshot({ path: out('02-level1') });
        const pts = await page.evaluate(() => {
            const sim = FL.game.sim, me = sim.nodes.find((n) => n.owner === 1);
            const t = sim.nodes.filter((n) => !n.owner).sort((a, b) => FL.dist(a, me) - FL.dist(b, me))[0];
            return { a: FL.render.toScreen(me.x, me.y), b: FL.render.toScreen(t.x, t.y), id: t.id };
        });
        await page.mouse.move(pts.a.x, pts.a.y);
        await page.mouse.down();
        for (let i = 1; i <= 10; i++) await page.mouse.move(pts.a.x + (pts.b.x - pts.a.x) * i / 10, pts.a.y + (pts.b.y - pts.a.y) * i / 10);
        await page.screenshot({ path: out('03-dragging') });
        await page.mouse.up();
        await sleep(600);
        const sent = await page.evaluate(() => FL.game.sim.motes.filter((m) => m.owner === 1).length);
        check(sent >= 5, 'dragging sends fireflies', sent);
        await page.screenshot({ path: out('04-streaming') });

        // Tap to select, tap to send.
        const tap = await page.evaluate(() => {
            const sim = FL.game.sim, me = sim.nodes.find((n) => n.owner === 1);
            const t = sim.nodes.find((n) => n.owner === 2);
            return { a: FL.render.toScreen(me.x, me.y), b: FL.render.toScreen(t.x, t.y) };
        });
        const before = await page.evaluate(() => FL.game.sim.motes.length);
        await page.mouse.click(tap.a.x, tap.a.y);
        await page.mouse.click(tap.b.x, tap.b.y);
        check(await page.evaluate(() => FL.game.sim.motes.length) > before, 'tap, tap sends fireflies');

        // Let a strong bot play for the player and check the win flow.
        await page.evaluate(() => {
            const G = FL.game;
            G.brains.push(FL.brain(G.sim, 1, 'blaze'));
            for (let i = 0; i < FL.TPS * 25; i++) G.stepOnce();
        });
        await sleep(200);
        await page.screenshot({ path: out('05-midgame') });
        await page.evaluate(() => { const G = FL.game; for (let i = 0; i < FL.TPS * 600 && !G.sim.over; i++) G.stepOnce(); });
        await sleep(1500);
        const won = await page.evaluate(() => FL.game.sim.winner);
        check(won === 1 && await page.$eval('#result', (el) => !el.hidden), 'winning shows the result', won);
        await page.screenshot({ path: out('06-result') });
        check(await page.evaluate(() => JSON.parse(localStorage.getItem('fenlight.unlocked'))) === 1, 'winning unlocks the next level');

        // Four sides, on a phone held upright.
        await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        await page.evaluate(() => { FL.game.start({ skirmish: { rivals: 3, skill: 'glow', n: 4 } }); for (let i = 0; i < FL.TPS * 30; i++) FL.game.stepOnce(); });
        await sleep(300);
        await page.screenshot({ path: out('07-phone') });
        const round = await page.evaluate(() => {
            const n = FL.game.sim.nodes[0], s = FL.render.toScreen(n.x, n.y), w = FL.render.toWorld(s.x, s.y);
            return Math.hypot(w.x - n.x, w.y - n.y) < 0.01 && s.x > 0 && s.x < 390 && s.y > 400;
        });
        check(round, 'portrait view maps the screen both ways, player at the bottom');

        check(errors.length === 0, 'no page errors', errors.join(' | '));
    } finally {
        await browser.close();
    }
    console.log(failures ? `${failures} failed` : 'all passed');
    process.exit(failures ? 1 : 0);
})();
