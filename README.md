# Packet Loss

**[Play it in your browser →](https://snowu.github.io/packet-loss/)** · [the original 2D game](https://snowu.github.io/packet-loss/legacy/)

First-person rooftop parkour across a neon city in the rain. The movement owes a great deal to Mirror's Edge; the city grew out of the 2D game. No fighting: just momentum, and a clean line.

**Status:** being rebuilt from the 2D runner, which is parked in [`legacy/`](legacy/). So far there are two timed courses with medals, checkpoint splits and the ghost of your best run, and a practice yard with no clock, which you can also play with a drone hunting you. **Free run** is a whole district with no clock: find 20 packets and get them to the red rings while three drones look for you. **Endless** builds a new course ahead of you as you run, with a swarm behind you: a fall ends it, and so does slowing down. The second course, the towers, climbs 25 metres and dives back down, with a shortcut on every leg; gold needs them. [docs/PLAN.md](docs/PLAN.md) says what comes next.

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

- `src/sim/` is the game: no three.js and no DOM, stepped 120 times a second. `config.ts` holds every number worth tuning, `levels.ts` lays out the courses and `district.ts` the free-run district.
- `src/view/` draws it. `mood.ts` sets each place's colours and weather, `surface.ts` is the one material the city is made of, `kit.ts` holds the modelled parts, `hand.ts`, `leg.ts` and `body.ts` the runner. `src/audio.ts` makes every sound; there are no audio files.
- `npm test` has a bot run every way through every course by the player's own rules, again with hurried timing, checks that each shortcut saves time, checks each move, mashes random buttons to look for ways to get stuck, checks that the camera never jolts, and runs both courses with nobody touching the look.
- `npm run single` packs the game into one file, `dist/packet-loss.html`.
- After `npm run build`, `node scripts/shots.cjs <folder> 2 8 13.5` takes pictures at those seconds of the bot's run (needs Playwright).
- When a course changes, give it a new id in `COURSES` (`src/main.ts`) and `src/sim/medals.ts`, so old times and ghosts retire.

The hand mesh is the [WebXR generic hand](https://github.com/immersive-web/webxr-input-profiles) (MIT, see `src/art/hand-LICENSE.md`). The pictures on the screens are the 2D game's own.
