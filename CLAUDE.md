# CLAUDE.md

Guidance for Claude Code (and anyone else) working on this repo.

## Project

**Fenlight** is the owner's own real-time strategy game in the "node capture" genre (the kind where bases grow units and you swipe to send them). The owner loves a phone game of this kind. Fenlight is an original game: its own name, theme (lanterns on lily pads in a night fen, fireflies as units), art, levels and sound. Don't copy the name, look, levels or text of any existing game. It should play well with a mouse and on a phone (touch, portrait or landscape).

## Running and testing

- **Play:** double-click `index.html`. No server, build step or install.
- **Test:** `npm install` once, then `npm test` (rules and bots in Node, then the page in Chrome with `?seed=1`). Look at `tests/shots/` after visual changes.
- **Balance:** `npm run balance -- <matches> <skill of side 1> <skill of the rest> <rivals>`, e.g. `npm run balance -- 60 blaze glow 1`. Run it after any change to `bot.js` or the numbers in `data.js`.
- `package.json` is dev tooling only. The game must keep working with no npm install.

## Architecture

Plain scripts (no modules, so `file://` works) on the global `FL` namespace. `FL.game` is exposed for the console and the test.

- `js/util.js`: world size (960 x 640), tick rate, seeded RNG, safe `localStorage`.
- `js/data.js`: every balance number, colours, bot skills (`FL.BRAINS`) and the campaign (`FL.LEVELS`).
- `js/sim.js`: the whole simulation at 60 ticks a second, with no DOM, so it also runs in Node. `createMatch` builds a map by repeating one side's share round the centre, so all sides start fair. Each firefly in flight is its own object (`sim.motes`); rival fireflies that come within `FL.HIT` destroy each other (spatial hash). Reports through `sim.events`.
- `js/bot.js`: `FL.think` runs each bot's `decide` every `interval` seconds: defend, pick the best target (growth gained per firefly spent and distance flown), feed the front line.
- `js/render.js`: canvas drawing. On a tall screen the world is turned a quarter (`toWorld`/`toScreen`) so the player sits at the bottom; text is turned back upright.
- `js/sound.js`: Web Audio bells. `js/game.js`: input (drag or tap-tap), match flow, menus, HUD.

## Design decisions

- Bots play by the player's rules and score every lantern they don't own the same way, so they don't gang up on the player.
- A garrison equal to the attackers leaves a lantern at 0, still held; one more takes it.
- Bots fill up and stop trading one for one when nearly full (`full > 0.8` in `bot.js`); without that, two careful bots stalemate for ever.
- Difficulty has to show up in results: Blaze should beat Glow, and Glow should beat Glimmer, in most 1v1 matches.
- Bot tuning has only been measured bot against bot. The owner's play tests should decide difficulty.

## Git

Don't add a `Co-Authored-By` or other Claude attribution lines to commits.
