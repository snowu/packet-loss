# Working rules for agents

- The movement is the point. It must be smooth and never clunky: the player should not be stopped, snapped or jolted by something they could not see coming.
- Rules live in `src/sim/`, free of three.js and the DOM. Tune in `src/sim/config.ts`.
- Red means "use this". Nothing else in the level may be red.
- When you change the course, move the bot's route (`go`) with it. `npm test` must show the bot finishing with no falls, hard landings or bonks.
- Run `npm test` and `npm run typecheck` before you commit.
