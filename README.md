# TIDEWHEEL GP — drift to boost, cut the low-tide causeway: 12 seeded circuits × 8 karts × 6 comeback items

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zaww-rz/makefun-tidewheel-gp-dec22/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zaww-rz/makefun-tidewheel-gp-dec22/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Entered in the make.fun best kart racer game bounty: https://make.fun/bounty/best-kart-racer-game-20261222-1600

A complete pseudo-3D kart racer in plain Canvas — no engine, no network,
no assets. Every kart, palm, conch shell and engine note is drawn or
synthesised by the game's own code.

## The twist

**Boost comes only from drifting.** There is no boost button: hold drift
through a bend, charge blue then gold, and release for flaming boost.
Drift longer for a bigger boost, but your line widens toward the edge.

**The low-tide causeway.** One bend on every circuit hides a sand
causeway on its inside. At low tide it is dry, shorter and faster than
the road; at high tide it floods and crawls. The tide flips every lap —
read the sign before the bend and choose your line.

## What's in the race

- **12 seeded circuits** — 3 biomes (Coral Coast, Moon Lagoon, Ember
  Dunes) × 4 layouts (Grand Sweeper, Hairpin Steps, Tidewater Esses,
  Lighthouse Climb), each with its own hills, props and causeway bend.
- **8 karts** — you start 8th against 7 named rivals with distinct
  colours, racing lines, drift-boosts of their own and light
  rubber-banding that keeps the pack honest.
- **6 comeback items** from floating item boxes, weighted by position
  (leaders defend, tail-enders get race-changers): Tide Boost, Kelp
  Slick, homing Conch Shell, Bubble Shield, Starfish Magnet and
  Anchor Drop. Every hit spins its victim **exactly once** — a shield
  blocks one hit, and a spinning kart cannot be re-spun.
- **3 laps**, grid countdown, live position, minimap, standings tower,
  final-lap and tide-flip banners, finish arch and podium.
- Procedural WebAudio: engine, drift, items, boost, countdown, fanfare.

## Controls

| Input | Action |
| --- | --- |
| Arrow keys / WASD | steer, accelerate, brake |
| Shift / Space (hold in bends) | drift to charge boost, release to fire |
| E / Ctrl / click | use item |
| Enter | start race |
| 1–9, 0, -, = | pick circuit in the menu (or click) |
| Mouse drag | optional steering |
| P / R / M / Esc | pause / restart / mute / menu |

## Run it

Serve `game/` with any static server and open it in desktop Chrome:

```sh
node serve.ts        # then open http://localhost:8080
node test.mjs        # logic + packaging checks (counts, drift, items, tide, bot races)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the hand-in dossier
```

Screenshot scenes are staged deterministically with
`?shot=cover|grid|item|finish&seed=1`.

## Structure

One job per file under `game/src/`: `track-builder` (seeded circuits),
`kart-physics` + `drift-boost` (motion and the boost rule),
`items-comeback` (position-weighted items, spin-once), `ai-racers`
(racing lines, rubber-band), `causeway-tide` (the shortcut rule),
`race-state` (grid, laps, finish), `render-track` (pseudo-3D scene),
`kart-art` (procedural karts), `hud-race` (HUD, menu, podium),
`input-controls`, `audio-engine`, `particles-juice`, `shot-scenes`,
`circuits-catalog`, `rng-seeded`, `main`.

MIT licensed. Original names, art and sounds throughout.
