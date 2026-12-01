# Ember Isle — a tiny survival game

Shipwrecked on a wild isle. Chop wood, mine stone, pick berries, raise a
campfire before dark — the wolves come out at night. Survive as many days
as you can.

Original game, written for the make.fun bounty **“Make the best survival
game”** (`best-survival-game-20261130-2200`). All art is drawn in code on a
canvas, all sounds are synthesized with WebAudio — no copied assets, no
network requests, no libraries.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts`, then
http://localhost:8080 — any static server works). No build step.

| Input | Action |
|---|---|
| WASD / arrows | Move (axe follows the mouse) |
| Click / Space | Chop, mine & fight (Space also swings while building) |
| E | Eat berries (+22 hunger) |
| Q | Eat meat (+30 hunger) |
| 1 / 2 / 3 | Campfire / Wood Wall / Spike Trap, then click to build |
| B | Build mode on/off (right-click cancels) |
| P | Pause · M mute · H help |

Systems: day/night cycle (180 s/day), hunger that drains and hurts at zero,
wolves that hunt at night, campfire light that keeps wolves back and slowly
heals you, walls that block wolves, spike traps that wound them, drops,
particles, floating combat text, title / pause / game-over screens.

## Files

- `main.ts` — the make.fun entry program: copies `game/` + `screenshots/`
  to `/output` (`$MAKEFUN_OUTPUT_DIR` outside the grader) and writes
  `/output/dossier.json` via `vendor/makefun-game.ts` (kit file, unchanged).
- `game/` — the playable game, plain static files: `index.html` + ES
  modules under `game/src/` (`main`, `world`, `render`, `input`, `audio`,
  `shots`, `random`, `config`).
- `screenshots/` — 4 real renders of the game (JPEG, each < 256 KiB):
  `1-day.jpg` (gathering by the shore), `2-night.jpg` (campfire camp under
  attack), `3-build.jpg` (placing a wall), `4-fight.jpg` (axe vs wolf at dusk).
- `scripts/shots.mjs` — retakes the screenshots in headless Chromium
  (Playwright); `scripts/smoke.mjs` — 10 gameplay assertions with synthetic
  input; both need `npm install` (playwright-core) first.
- `transcripts/BUILD_LOG.md` — the build log for this entry.

## Verification (2026-12-01, Node v24.22.1, headless Chromium)

- `node scripts/smoke.mjs` — 10/10 PASS (title → start → move → chop →
  eat → build → wolf fight → game over → restart), no page errors.
- 40 s soak across dusk → night: 3 wolves spawned, no errors.
- `node scripts/shots.mjs` — 4 screenshots, no console errors, no external
  (non-localhost) requests.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` — exit 0, `dossier.json` written
  (text 64,074 bytes, under the 163,840 cap; 4 images).

## License

MIT — see `LICENSE`.
