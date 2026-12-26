# Fenlight

A small real-time strategy game. Lanterns float on a night fen, each growing fireflies. Send your fireflies to light unlit lanterns and take your rivals' lanterns until the whole fen glows your colour.

**▶ Play it here: https://marbam.github.io/fenlight/** (works on a phone too)

## Play

Play online at the link above, or open `index.html` from a copy of this repo in a browser.

- **Drag** from one of your lanterns to any other lantern to send fireflies. Drag across several of your own on the way to send from all of them.
- Or **tap** your lantern, then **tap** where to send.
- The **50%** button sets how much each lantern sends (25%, 50% or all). Keys: `S` changes the share, `F` toggles 2× speed, `Space` pauses.
- More fireflies than a lantern holds takes it. Rival fireflies that meet in flight destroy each other.

There are 15 campaign levels against rivals of three skills (Glimmer, Glow, Blaze), plus a skirmish mode with 1 to 3 rivals.

## Develop

```
npm install
npm test                                # rules, bots, and the page in headless Chrome
npm run balance -- 60 blaze glow 1      # bot-vs-bot results
```
