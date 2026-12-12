# Lantern Deep — The Cartographer's Descent

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/yyzasd/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/yyzasd/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=best-maze-game-20261212-1200)

**Lantern Deep** is an original maze game about mapping what you cannot see.
You are a cartographer descending five procedurally carved depths — Ember
Hollow, the Verdigris Vaults, the Violet Deep, the Frost Archive and the
Gilded Abyss — with one lantern and a parchment map that inks itself in as
you walk. The gold gate is always charted and glowing; the corridors to it
are not. Later depths lock the gate behind brass keys, sentries patrol the
dark and chase on sight, and every run is timed and counted against par:
a wrong turn costs seconds, steps and score, though the dead ends pay in
gems. Spend lantern oil to swell your light, a compass charge to paint the
true route to the next key or the gate, and your breadcrumb trail to find
your own way back.

## How to play

| Control | Action |
| --- | --- |
| WASD / arrow keys | Walk (smooth, with wall sliding) |
| Shift | Sprint (drains the stamina bar) |
| Mouse click on a cell | Chart a route there and walk it; steering cancels |
| F | Burn lantern oil — light swells, the map inks wider |
| C | Compass charge — paints the true route to key or gate |
| B | Toggle the breadcrumb trail |
| P / Esc | Pause · M mute · R restart depth · Enter confirm |

Pick WANDERER, CARTOGRAPHER or DELVER on the menu (lantern width, sentry
speed and score multiplier change). The top bar always shows time against
par, steps against the true route length, keys, gems, map percentage,
score and hearts; a sentry touch costs a heart and five seconds. Each
depth ends at the gate with stars, time, steps, keys, gems, map coverage
and score; clear all five to chart the deep. All sound — boot-steps, key
chimes, gate, sentry sting, win jingle — is synthesised with WebAudio.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files (canvas 2D, zero
dependencies) split into clearly named modules — `maze-generator.js`,
`fog-and-map.js`, `player-controls.js`, `sentries.js`, `render-maze.js`,
`hud.js`, `audio-synth.js`, `levels.js`, `shots.js`, `main.js`.
Screenshots in `screenshots/` are real renders of the game's own code,
staged deterministically with `?shot=cover|tools|deep|end&seed=lantern-deep`
(see `shots.json`); `?seed=` also fixes the mazes for a repeatable run.

## Entry

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with the
vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=rma1sy1g&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
