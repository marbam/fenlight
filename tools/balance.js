// Plays bot-only matches without a browser and reports who wins.
// node tools/balance.js [matches] [skill of side 1] [skill of the rest] [rivals]
// e.g. node tools/balance.js 40 blaze glow 1
const path = require('path');
for (const f of ['util', 'data', 'sim', 'bot']) require(path.join(__dirname, '..', 'js', f + '.js'));
const FL = globalThis.FL;

/** Play one all-bot match to the end (or 12 minutes). Returns { winner, seconds }. */
function playMatch(skills, seed, extra) {
    const sim = FL.createMatch(Object.assign({ seed, rivals: skills.length - 1, n: 4, neutral: 1, human: 0, limit: FL.TPS * 720 }, extra));
    const brains = skills.map((s, i) => FL.brain(sim, i + 1, s));
    while (!sim.over) {
        for (const br of brains) FL.think(sim, br);
        FL.step(sim);
        sim.events.length = 0;
    }
    return { winner: sim.winner, seconds: Math.round(sim.tick / FL.TPS), timedOut: !!sim.limit && sim.tick >= sim.limit };
}

if (require.main === module) {
    const games = +(process.argv[2] || 30);
    const first = process.argv[3] || 'blaze', rest = process.argv[4] || 'glow', rivals = +(process.argv[5] || 1);
    const skills = [first, ...new Array(rivals).fill(rest)];
    const wins = new Array(skills.length + 1).fill(0);
    let secs = 0, timeouts = 0;
    for (let g = 0; g < games; g++) {
        // Rotate seats so no corner is favoured.
        const shift = g % skills.length;
        const seated = skills.map((_, i) => skills[(i + shift) % skills.length]);
        const r = playMatch(seated, 500 + g, { centre: g % 3 === 0 });
        const orig = (r.winner - 1 + shift) % skills.length; // back to the index in `skills`
        wins[orig]++;
        secs += r.seconds;
        if (r.timedOut) timeouts++;
    }
    console.log(skills.map((s, i) => `${s}#${i}: ${wins[i]}`).join('  '), `| avg ${Math.round(secs / games)}s, ${timeouts} timed out`);
}

module.exports = { FL, playMatch };
