(function (FL) {
    'use strict';

    // Lantern sizes: radius, fireflies grown a second, the most it grows to, and a typical neutral garrison.
    FL.SIZES = {
        s: { r: 15, grow: 0.55, cap: 30, neutral: 7 },
        m: { r: 22, grow: 0.95, cap: 55, neutral: 13 },
        l: { r: 30, grow: 1.4, cap: 90, neutral: 22 },
    };
    FL.START = 20;     // fireflies in each side's first lantern
    FL.SPEED = 90;     // firefly flight speed, world pixels a second
    FL.EMIT = 50;      // fireflies leaving one lantern a second, so a big send makes a stream
    FL.HIT = 5;        // rival fireflies closer than this destroy each other in flight
    FL.GAP = 26;       // minimum space between lantern edges

    // Owner 0 is unlit (neutral). 1 is the player in a normal match.
    FL.COLORS = ['#7d8c96', '#ffb547', '#4fd6c8', '#b996ff', '#ff7fae'];
    FL.NAMES = ['Unlit', 'You', 'Teal', 'Violet', 'Rose'];

    // Bot skills. interval: seconds between decisions. margin: fireflies sent beyond what's needed.
    // noise: how badly it misjudges a garrison. multi: gathers from several lanterns for one attack.
    // defend: sends help to a lantern about to fall. feed: moves full back-line lanterns to the front.
    // read: how much it counts on a third side's fireflies already weakening a target.
    // caution: share of the target owner's nearer fireflies it expects as help. keep: fireflies left at home.
    FL.BRAINS = {
        glimmer: { name: 'Glimmer', interval: 3.2, margin: 6, noise: 0.35, multi: false, defend: false, feed: false, read: 0, caution: 0, keep: 2 },
        glow: { name: 'Glow', interval: 1.9, margin: 4, noise: 0.12, multi: true, defend: true, feed: true, read: 0.5, caution: 0.4, keep: 4 },
        blaze: { name: 'Blaze', interval: 1.0, margin: 4, noise: 0, multi: true, defend: true, feed: true, read: 1, caution: 0.3, keep: 3 },
    };

    // The campaign. n: unlit lanterns per side. neutral: garrison multiplier. centre: a big lantern in the middle.
    FL.LEVELS = [
        { name: 'First Light', rivals: ['glimmer'], n: 3, neutral: 0.6, hint: 'Drag from your lantern to another to send half its fireflies. Take the unlit lanterns, then the teal ones.' },
        { name: 'Reed Bank', rivals: ['glimmer'], n: 5, neutral: 0.8, hint: 'Drag across several of your lanterns before letting go to send from all of them at once.' },
        { name: 'Still Water', rivals: ['glow'], n: 4, neutral: 0.9, hint: 'Fireflies that meet in flight destroy each other. Strike where your rival is thin.' },
        { name: 'Three Banks', rivals: ['glimmer', 'glimmer'], n: 3, neutral: 0.9, hint: 'Rivals fight each other too. Let them.' },
        { name: 'The Heart', rivals: ['glow'], n: 5, neutral: 1, centre: true },
        { name: 'Mist', rivals: ['glow', 'glimmer'], n: 4, neutral: 1 },
        { name: 'Ember Fen', rivals: ['blaze'], n: 4, neutral: 1 },
        { name: 'Four Corners', rivals: ['glimmer', 'glimmer', 'glimmer'], n: 3, neutral: 1 },
        { name: 'Deep Pools', rivals: ['glow', 'glow'], n: 4, neutral: 1.2 },
        { name: 'Long Night', rivals: ['blaze'], n: 6, neutral: 1.3, centre: true },
        { name: 'Crowded Marsh', rivals: ['glow', 'glimmer', 'glimmer'], n: 3, neutral: 1 },
        { name: 'Twin Fires', rivals: ['blaze', 'glow'], n: 4, neutral: 1.1 },
        { name: 'Willow Ring', rivals: ['glow', 'glow', 'glow'], n: 3, neutral: 1.1, centre: true },
        { name: 'Burning Reeds', rivals: ['blaze', 'blaze'], n: 5, neutral: 1.2 },
        { name: 'Last Lantern', rivals: ['blaze', 'glow', 'glow'], n: 3, neutral: 1.2 },
    ];
    FL.levelSeed = (i) => 1009 + i * 7919;
})(globalThis.FL);
