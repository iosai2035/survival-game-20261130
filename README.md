# survival-game-20261130

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/iosai2035/survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/iosai2035/survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Briarlight** — a complete original 2D survival game that plays offline in a desktop browser. You are a hooded forager on a forest island: chop trees, mine stone, pick berries and hunt rabbits by day; craft a stone axe, a campfire, a torch and wooden walls before dark; then hold your firelight against the wolves of the night while hunger and cold wear you down. Survive dawn, and do it again — one night harder than the last.

Health, hunger and warmth drain in real time. Berries and cooked meat refill hunger; raw meat is a gamble. A campfire warms you, cooks your meat and holds the wolves at the edge of its light; walls hold them out entirely. Rabbits flee, deer watch from the treeline, and the island regrows at dawn.

## What is in the game

- **Gathering** — chop trees for wood, mine rocks for stone, pick berry bushes, pull fiber from grass tufts, hunt rabbits for raw meat.
- **Crafting** — stone axe (faster chopping, stronger fighting), campfire (light, warmth, cooks meat), torch (carry light), wooden wall (wolves cannot pass).
- **Meters** — health, hunger and warmth, all draining in real time; an empty belly or a cold night costs health.
- **Day and night** — a full cycle with dawn, dusk, moonlight, stars, fireflies and drifting embers; wolves spawn at dusk and hunt until dawn.
- **Feel** — a dodge roll, floating pickup labels, gather progress rings, a fire that crackles louder as you near it, and every sound synthesized live with WebAudio.
- **Screenshots** — the game stages its own scenes deterministically (`?shot=day|night|craft|dawn&seed=1`), so every screenshot is a real render of the game's code, frozen at one frame.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. WASD or arrows to move, E or click to gather and attack, C to craft, Space to dodge, 1–6 to use the hotbar, M to mute. No network, no build step, no files beyond game/.

---

<sub>Entered on [make.fun](https://make.fun/?ref=57z043hx&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
