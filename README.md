# Site Survey

A browser puzzle game about signal coverage on a live construction site. Place IoT
sensors so every marked zone receives a signal, within a fixed credit budget.

**Play:** https://asmaaelsaied.github.io/site-survey/

No engine, no libraries, no build step — plain HTML, CSS and a 2D canvas in a single file.

---

## Why this subject

I spent four and a half years as an iOS engineer on a construction documentation
platform, where part of my work was integrating a 360° camera over Bluetooth and
Wi-Fi and owning the capture pipeline behind it: connection handling, drop
detection mid-session, and session recovery instead of silent data loss. Coverage,
falloff and dead zones on a noisy site were a real problem, not a theme I picked
for flavour. The game is that problem turned into a puzzle.

## Mechanics

Three units, each with a reason to exist:

| Unit | Cost | Behaviour |
|---|---|---|
| **Beacon** | 3 | Omnidirectional, range 3. Cheap and dependable. |
| **Directional** | 4 | Range 6 inside a 90° cone. Rotatable. |
| **Repeater** | 5 | Covers almost nothing itself; adds +2 range to every other unit within 5 tiles. |

Three constraints that make placement a decision rather than a chore:

- **Occlusion** — walls block signal outright; line of sight is traced per tile.
- **Live work areas** — hatched ground that signal crosses but you cannot mount on,
  so zones can be pushed deliberately out of beacon reach and into directional or
  repeater territory.
- **Interference** — two units on neighbouring tiles jam each other and each lose
  3 range, so a repeater has to sit close enough to help (≤5) but far enough not to
  jam (>1 tile).

## Progression

Ten sites, each introducing exactly one idea before combining it:

1. **Open Ground** — the beacon
2. **Partition** — walls block signal
3. **Four Corners** — one budget, four zones
4. **Live Floor** — ground you cannot mount on, so the directional earns its cost
5. **Two Bays** — no single cone reaches both
6. **Dead Zone** — out of reach for any one unit; the repeater
7. **Crosstalk** — interference
8. **The Yard** — mixed ground
9. **Full Survey** — everything at once
10. **Relay Chain** — stacked repeaters

Each site scores three stars at par, two within par + 2.

## Level verification

Hand-designed levels are easy to ship broken. `verify.js` runs the same simulation
the game uses and searches for a working layout on every level — exhaustive for one
and two units, then a randomised greedy search with a distance-to-coverage heuristic
so that repeaters (which cover nothing by themselves and so are invisible to a naive
greedy score) can still be chosen. Par and budget for each level come from the
cheapest solution it actually found, so no level ships without a checked solution
behind it.

An early run caught a real bug: units could be mounted directly onto the zone being
surveyed, which meant every level collapsed to one cheap beacon and the other two
units were decorative. The verifier reported "all ten solved with beacons only",
which is how it surfaced.

A Playwright pass then plays all ten levels end to end through real mouse clicks in
a real browser and asserts each one completes at par with no console errors.

```
node verify.js     # search for solutions, write par.json
node test2.js      # play every level in a browser, assert par and no errors
```

## Build

```
python3 build.py   # inlines engine.js + levels.js + budgets + game.js into index.html
```

`index.html` is the whole game — open the file directly, or host it anywhere static.

## Structure

- `engine.js` — simulation: map parsing, line of sight, repeater boosts, interference, coverage
- `levels.js` — the ten sites as ASCII maps
- `game.js` — rendering, input, progression, audio
- `verify.js` — solver that validates every level and sets par
- `test2.js` — browser playthrough of all ten levels
- `index.html` — built, self-contained

## How it was built

Written with Claude Code. I used it the way I use it at work: for the first pass at
the simulation and rendering, and then as something to argue with over design. The
level-verification step came out of that — it was faster to write a solver than to
trust ten hand-made levels, and the solver immediately found the mount-on-zone bug
that had quietly flattened the whole game.

— Asmaa Elsaied · [LinkedIn](https://linkedin.com/in/asmaaelsaied)
