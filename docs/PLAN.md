# The rebuild

Packet Loss is now a first-person game. The 2D runner is parked in `legacy/`, still tested, still built, and playable at `/legacy/`. Nothing in `src/` may import from it: carry ideas across and rewrite them.

Decided by the owner: movement matters most (smooth, never clunky); Mirror's Edge is the reference; three.js stays, because it has no lag on a phone; environments are simple but must look superb.

## What carries over, and what is rebuilt

| From the 2D game | In 3D |
|---|---|
| Physics, autopilot | **Rebuilt**: `src/sim/player.ts`, `bot.ts` |
| Trials with ghosts and splits | **Rebuilt**: two courses, with medals. To do: more courses, the daily |
| Synthesized sound and music | **Rebuilt**: `src/audio.ts` |
| Installable, offline, self-updating | **Rebuilt**, and takes over from old installs |
| Heist rules: trace, integrity, routes, contracts, deals, unlocks (`legacy/src/sim/`) | **Rules can carry over** almost as they are: they are plain numbers with no drawing. Hazards need 3D shapes |
| Chrome upgrades | **Carry over** the ones that change movement, as edits to `config.ts` |
| Five district palettes | **Carry over** as sky, sun, fog and accent colours |
| Course generator | **Rethink**: it lays out a flat strip. Likely hand-made roof pieces joined at random |
| Pixel art, runner rig, billboards | **Not reused** |

## Order (proposed)

1. Look: glass, contact shade and bounce are in. Next: finishing effects on fast machines, signs, and richer roofs.
2. More to run: the towers and medals are in.
3. Districts.
4. The heist.
