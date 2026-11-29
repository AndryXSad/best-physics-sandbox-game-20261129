# Tumbleworks — Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/AndryXSad/best-physics-sandbox-game-20261129/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/AndryXSad/best-physics-sandbox-game-20261129/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Tumbleworks** is a complete physics sandbox game that runs in a desktop browser from static files, with no network request. Build structures from wood and steel beams, blocks, balls, wheels, ropes, balloons and bombs — then watch them stand, sag, snap and collapse under a real Verlet physics simulation.

## How to play

- **Build:** pick a part from the toolbar, click the scene to place it. Scroll the mouse wheel to rotate beams before placing. Drag with Rope from one part to another to tie them together.
- **Play live:** Grab drags parts around while the simulation runs. Click a Bomb to detonate it. Anchor Pin freezes a joint in place.
- **Physics:** wood beams glow red as they strain, then snap. Steel holds. Balloons lift what they are tied to. Bombs break everything nearby. Flip gravity, add wind, or slow time to 0.4x.
- **Challenges:** Free Play, Sky Tower (reach the ribbon and hold it), Gap Bridge (span the pit, roll the ball home), and Demolition (knock the tower down with 3 bombs). Stars for doing it with fewer parts.

## Controls

| Key | Action |
| --- | --- |
| 1–9, 0 | Pick a toolbar part |
| Space | Pause / resume |
| G | Grab tool |
| L | Slow motion |
| R | Reset challenge |
| C | Clear the scene |
| M | Sound on/off |
| H | Help |

## Run it

```sh
# from this repo — serve the game/ folder with any static server:
node serve.ts
# then open http://localhost:8080
```

No build step, no dependencies, no network requests: `game/index.html` and its scripts under `game/src/` are the whole game. Sounds are synthesised with WebAudio.

---

<sub>Entered on [make.fun](https://make.fun/?ref=anzzz&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
