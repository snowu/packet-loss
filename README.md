# Packet Loss

**[Play it in your browser →](https://snowu.github.io/packet-loss/)**

First-person rooftop parkour across a neon city in the rain. The movement owes a great deal to Mirror's Edge. No fighting: just momentum, and a clean line.

- **Ten courses** made by hand, from The way down (easy) to The needle (expert) and Dead air (impossible, but a bot does it by your rules), with medals, splits at each checkpoint and the ghost of your best run. You can also race a rival who knows every cut, or have it run just ahead and show you the way (`src/sim/rival.ts`).
- **Endless** builds a new course ahead of you as you run, with a swarm behind you.
- **Free run** is a city with no edge and no clock, new every time: explore it block by block, find packets and deliver them while drones look for you, or race from a green ring to a hoop some blocks off.
- **Heist** is a night of deliveries with drones on your tail, and upgrades to buy with the pay.
- **A course builder**, on a computer, to make your own.

[docs/PLAN.md](docs/PLAN.md) says what has been decided and what comes next.

## Play

```bash
npm install
npm run dev
```

| | Keys | Gamepad | Touch (phone sideways) |
|---|---|---|---|
| Move, look | W A S D, mouse | Sticks | Left thumb, right thumb |
| Jump, vault, climb, kick off a wall | Space | A, LB, RB | Jump |
| Slide, roll | Shift or C | B, triggers | Slide |
| Turn round | Q, E or right click | X, Y | Turn |
| Last checkpoint, restart, pause | F, R, Esc | Back, –, Start | Pause menu |

On a phone, move your thumb slowly to aim and flick it to turn fast. The view also turns by itself towards where the way goes next. Look round yourself and it lets go, then comes back gently. "Look ahead for me" in Settings switches it on or off, on any device.

## The moves

- **Run.** You reach 6 m/s almost at once and 10 m/s over about three seconds. Clean moves take you past that, and it bleeds away slowly.
- **Vault.** Waist-high things never stop you. Press jump as you reach one and you gain speed; don't, and you lose a little.
- **Ledges.** Jump at anything up to about 2.3 m above your feet and you pull up, keeping most of your speed.
- **Climb.** Hold jump into a tall wall to run up it. Turn and jump to kick off to a ledge behind you.
- **Wall run.** Jump along a wall and keep running. Jump to kick off; looking away from the wall aims the kick.
- **Slide.** A burst of speed, then drag. Slopes speed you up. Jumping out keeps it all.
- **Roll.** After a drop of 5 m or more, press slide just before you land, or land hard and lose two thirds of your speed.
- **Drones** hunt with a searchlight. In it, your trace fills, slower the faster you run. Get something between you or outrun it, and it gives up.
- **Pads** spring you up when you jump on them. **Cables** are caught by jumping near them.
- **Runner’s instinct** paints everything you can use red. It comes on by itself when you keep falling at the same place, or always, or never: it is in Settings.

## Work on it

- `src/sim/` is the game: no three.js and no DOM, stepped 120 times a second. `config.ts` holds every number worth tuning, `levels.ts`, `down.ts`, `works.ts`, `spiral.ts`, `beacon.ts`, `relay.ts`, `needle.ts` and `deadair.ts` lay out the courses, `blocks.ts` holds the hand-made blocks of the free-run city, `city.ts` joins them up without end, and `district.ts` is where the Heist takes place.
- `src/view/` draws it. `mood.ts` sets each place's colours and weather, `surface.ts` is the one material the city is made of, `kit.ts` holds the modelled parts, `hand.ts`, `leg.ts` and `body.ts` the runner. `src/audio.ts` makes every sound; there are no audio files.
- `npm test` has a bot run every way through every course by the player's own rules, again with hurried timing, checks that each shortcut saves time, checks each move, mashes random buttons to look for ways to get stuck, checks that the camera never jolts, and runs the courses with nobody touching the look.
- `npm run single` packs the game into one file, `dist/packet-loss.html`.
- After `npm run build`, `node scripts/shots.cjs <folder> 2 8 13.5` takes pictures at those seconds of the bot's run (needs Playwright).
- When a course changes, raise its number in `slot` (`src/main.ts`), so old times and ghosts retire, and check its medals in `src/sim/medals.ts`.

The hand mesh is the [WebXR generic hand](https://github.com/immersive-web/webxr-input-profiles) (MIT, see `src/art/hand-LICENSE.md`).
