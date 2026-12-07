# sunday-strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/line-gram/sunday-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/line-gram/sunday-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Sunday Strikers is a 5-a-side arcade soccer game that runs in a desktop browser from its own files — no build step, no network requests. The Crimson Comets take on the Azure Anchors in a three-minute match on a striped pitch in front of a crowd that jumps out of its seats when a goal goes in.

You drive one Comet at a time (the gold ring shows who). Sprinting drains stamina, so a burst has to be spent, not held. Passes pick the best-placed teammate in the direction you are running; shots rise off the pitch toward the mouse or the goal. The Anchors press the ball carrier, your teammates make supporting runs, and both goalkeepers track the ball and dive at fast shots. The clock runs only while the ball is live, the scoreboard counts the match down to full time, and R starts a fresh one.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 and press SPACE or click to kick off.

Controls: WASD or arrow keys to run, SHIFT to sprint, SPACE to pass (or to lunge at the carrier while defending), CLICK or K to shoot, P to pause, M to mute the sound. Every sound is synthesised with WebAudio — there are no audio files.

## Layout

- `game/` — the game itself: `index.html` plus one clear job per file under `src/` (config, input, audio, physics, players, match, render, main).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — four real renders of the game, taken in a browser from `?shot=` scenes.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0dq6epwb&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
