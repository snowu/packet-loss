# Working rules for agents

- The movement is the point. It must be smooth and never clunky: the player should not be stopped, snapped or jolted by something they could not see coming.
- Rules live in `src/sim/`, free of three.js and the DOM. Tune in `src/sim/config.ts`.
- Red is the runner's instinct: it means "use this", and nothing else in the level may be red but the delivery rings. It is off until you are stuck or ask for it in Settings, so everything you can use must also read by its shape, its place and its light.
- What stands on a roof must make sense there: one big unit or a pipe across, not a row of the same box.
- A long wall to run along is the back of a big screen: cabinets, posts and braces on the runner's side, the advert on the street side (`behind` in `src/view/scene.ts`). About one in three is the brick side of a building with a mural on it instead (`gable`). Cabinets and murals always mean you can run on it, so use them for nothing else.
- The weather (`src/view/weather.ts`) builds and clears during a run. It is looks and sound only, and the next roof must always be easy to see through it.
- Traffic (`src/view/cars.ts`) is scenery: it keeps to its lanes, clear of the roofs you run on, and none of it is red.
- The towers you climb (`src/sim/spiral.ts`, `src/sim/beacon.ts`) stack their floors: check what hangs over a spot before you put something there. A way up only counts as a shortcut if it beats going round, and a climb costs about 4 s.
- The free-run city is made of blocks (`src/sim/blocks.ts`). Each must keep the promise at the top of that file, so that any two fit together, and every way through it is a link the bot can run (`tests/city.test.ts`). Cable posts stand about 2.7 and 7.3 m off the middle of a side, so lead no way there. A new block is one more entry in `BLOCKS`, with a different move at each corner (`corners`): the city must never be mostly flat roofs to hop between, and small clutter to vault is not variety; nothing in the city may stand that is not solid, because people come from every side.
- Green rings and the chequered hoop are races in the city (`src/sim/race.ts`). A race is offered only once the bot has run it, so never show one that is not proven.
- When you change the course, move the bot's route (`go`) with it. `npm test` must show the bot finishing with no falls, hard landings or bonks.
- [docs/LIMITS.md](docs/LIMITS.md) is the measured reach and timing of every move. Build to it: a key press on the expert course (`src/sim/needle.ts`) gets 0.10 to 0.18 s, on the impossible one (`src/sim/deadair.ts`) 0.06 to 0.11 s and never less, anywhere else at least 0.2 s. If you change a move or a course, run `npm run limits` and look at what it changed.
- The ways up a building in the city are `rise` in `src/sim/blocks.ts`: chimney, hoist, fan (`blower`) and springs. They fit the same place, so mix them, and never give a block only one kind. What lifts you shows pale light moving the way it goes (`src/view/lifts.ts`); use that light for nothing else.
- A new move needs a pose in `src/view/figure.ts` too, or the rival will not show it. `tests/figure.test.ts` checks that no joint snaps.
- Courses go on the Courses page (`set` in `COURSES`), not on the front page: keep that to a handful of ways to play.
- Run `npm test` and `npm run typecheck` before you commit.
- `version.json` and `sw.js` must stay at the site root: installed copies of the game use them to find new releases.
- Import three.js add-ons from `three/addons/`.
