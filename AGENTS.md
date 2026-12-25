# Working rules for agents

- The movement is the point. It must be smooth and never clunky: the player should not be stopped, snapped or jolted by something they could not see coming.
- Rules live in `src/sim/`, free of three.js and the DOM. Tune in `src/sim/config.ts`.
- Red means "use this". Nothing else in the level may be red.
- When you change the course, move the bot's route (`go`) with it. `npm test` must show the bot finishing with no falls, hard landings or bonks.
- [docs/LIMITS.md](docs/LIMITS.md) is the measured reach and timing of every move. Build to it: a key press on the expert course (`src/sim/needle.ts`) gets 0.10 to 0.18 s, anywhere else at least 0.2 s. If you change a move or a course, run `npm run limits` and look at what it changed.
- Run `npm test` and `npm run typecheck` before you commit.
- `legacy/` is the parked 2D game, with its own package, tests and docs. Leave it working, and never import from it. See [docs/PLAN.md](docs/PLAN.md).
- `version.json` and `sw.js` must stay at the site root: installed copies of the 2D game use them to find this one.
- Import three.js add-ons from `three/addons/`.
