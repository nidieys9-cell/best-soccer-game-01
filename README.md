# SUNSET CUP SOCCER

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-01)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/nidieys9-cell/best-soccer-game-01/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/nidieys9-cell/best-soccer-game-01/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5-a-side arcade soccer game for the make.fun bounty
`best-soccer-game-20261207-1600` (make the best soccer game, December 2026).
Pure static files — no libraries, no network, no build step. Open `game/index.html`
in desktop Chrome and play.

## What it is

A two-minute match under the lights: the Amber Foxes (you) against the Teal Sharks (AI).

- **A real match** — kickoff countdown, a running clock, goals, throw-ins, goal
  kicks and corners, full time with a result and a rematch.
- **Depth** — passing with leading the receiver, shooting at the far post with a
  rising ball, pressing defenders who win the ball back, goalkeepers who rush
  out and parry shots, and stamina: sprinting drains it, walking restores it.
- **Feel** — a ball that rolls, rises and spins, a crowd that gets on its feet
  after a goal, a referee's whistle, a boot thump and a goal horn, all
  synthesised with WebAudio.
- **Look** — a striped pitch with marked boxes and arcs, two goals with nets,
  readable kits with numbers, and a broadcast scoreboard with the clock and a
  stamina bar.

## How to play

| Key | Action |
| --- | --- |
| Arrows / WASD | Move (you control the Fox nearest the ball) |
| Shift | Sprint (drains stamina) |
| Z | Pass to the best teammate |
| X | Shoot at the far post |
| Click the pitch | Pass towards that spot — click inside the box to shoot |
| P | Pause |
| M | Mute |
| R / Enter | Restart / rematch |

## How it works

- `game/src/config.js` — tuning numbers, teams, formations and colours.
- `game/src/physics.js` — the ball and the bodies: kicks, rolling, trapping.
- `game/src/ai.js` — where each player wants to be: pressing, shape, keeper.
- `game/src/world.js` — the match: kickoff, clock, goals, restarts, full time.
- `game/src/render.js` — the stands and crowd, the pitch, the players, the HUD.
- `game/src/audio.js` — WebAudio synth: whistle, kick, crowd, horn.
- `game/src/input.js` — keyboard and mouse.
- `game/src/shots.js` — staged screenshot scenes.
- `game/src/main.js` — the loop and the title / play / pause / full-time screens.
- `tools/sim.mjs` — headless Node match simulation (goal kicks, throw-ins, full match).
- `tools/playtest.mjs` — headless browser playtest (menu → match → pause → full time → rematch).
- `tools/shots.mjs` — headless screenshot capture over CDP.

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`.

## Screenshots

Four real renders of the game's own code: the title screen, a mid-match
dribble under pressure, a goal with the crowd on its feet, and full time.

## License

MIT — see [LICENSE](LICENSE).
