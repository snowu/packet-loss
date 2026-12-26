# The rebuild

Packet Loss is now a first-person game. The 2D runner is parked in `legacy/`, still tested, still built, and playable at `/legacy/`. Nothing in `src/` may import from it: carry ideas across and rewrite them.

Decided by the owner: movement matters most (smooth, never clunky); Mirror's Edge is the reference; three.js stays, because it has no lag on a phone; environments are simple but must look superb.

## Courses by hand

Courses are made by hand, easy to expert, in this order on the menu: The way down (`src/sim/down.ts`, every basic move once, every press at least a third of a second), Rooftops, The works (`src/sim/works.ts`, plant on the roofs: a low way through it and a quicker high one over the big units), The towers, The stack, The relay (`src/sim/relay.ts`, every move runs straight into the next, presses of a fifth of a second and up, one shortcut), The needle. Endless stays the only generated one.

## The course builder

On a computer, the menu has a course builder (`src/edit/`). A course is a list of pieces (`src/sim/plan.ts`), kept in the browser, and `compile` turns it into a world the ordinary rules run in. `src/view/plain.ts` draws it as bare shapes. Any course of ours can be opened in it and changed. **Copy as text** gives the whole course as one line: that is how a course made there gets to be built into the game.

## What carries over, and what is rebuilt

| From the 2D game | In 3D |
|---|---|
| Physics, autopilot | **Rebuilt**: `src/sim/player.ts`, `bot.ts` |
| Trials with ghosts and splits | **Rebuilt**: two courses, with medals. To do: more courses, the daily |
| Synthesized sound and music | **Rebuilt**: `src/audio.ts` |
| Installable, offline, self-updating | **Rebuilt**, and takes over from old installs |
| Heist rules: trace, integrity, routes, contracts, deals, unlocks (`legacy/src/sim/`) | **Rules can carry over** almost as they are: they are plain numbers with no drawing. Hazards need 3D shapes |
| Chrome upgrades | **Carry over** the ones that change movement, as edits to `config.ts` |
| Five district palettes | **Rebuilt**: three moods so far in `src/view/mood.ts` (storm, dusk, acid rain) |
| Course generator | **Rethink**: it lays out a flat strip. Likely hand-made roof pieces joined at random |
| Pixel art, runner rig, billboards | The adverts are on the city's screens. The rest is not reused |

## The look

Decided by the owner: not a copy of Mirror's Edge but the 2D game's cyberpunk rooftops, with neon, weather and stormy nights; proper hands, animation and modelled shapes. More detail is wanted still. It must stay free of lag on a phone: about 640,000 triangles and 270 draw calls at worst there now.

## Precision

The owner wants "a very precise game of skill and execution", with the limits of every move and what follows what defined very well. [LIMITS.md](LIMITS.md) holds them, measured from the game and checked by a test. Three rules came of it: a press is never lost, Jump pressed just as a vault begins still makes it a clean one, and a kick in the middle of a turn goes where the turn is going. As built, the courses are forgiving: nothing on the main way through Rooftops or The towers has less than a fifth of a second of room, and nearly all of it has a third.

## Order (proposed)

1. Look: neon city, storm, wet roofs, sculpted hands, clad red walls, four kinds of roof and a jointed body are in. Next: whatever looks cheapest in play.
2. Controls: on a phone the view looks ahead by itself (`src/sim/guide.ts`), and the look is slow for aiming and fast for a flick (`src/sim/swipe.ts`). Next: tune both by how they feel in the hand.
3. Modes:
   - **Free run:** the first district is in (`src/sim/district.ts`): 25 roofs, 24 packets, four drop-offs and three drones, no clock. Caught, you go back to the last drop-off and lose what you carry; a fall costs only time.
   - **Drones:** the owner likes them: "it's fun". They chase, and give up once they have lost sight of you for a few seconds. No fighting.
   - **Endless:** in (`src/sim/endless.ts`): a course that builds itself out of 24 proven moves, dealt so that none comes round too often and the riskier ones turn up as you go, harder up to 1,800 m, drawn a small step a frame. A fall ends it, and so does the swarm. The owner's rule: the swarm must never be fast enough to catch a clean run, only fast enough to leave little room for mistakes. `SWARM.fast` stays below a clean run's pace (about 10.3 m/s), and the tests check it.
   - **Heist:** in (`src/sim/heist.ts`): six deliveries over the district in a storm. Choose the plain package or the awkward one that pays more; it calls out your position every few seconds and the nearest drones come to look. Extra pay for speed and for a contract; falls cost a share, a catch costs the package, and a second catch ends it. Drones go from two to four. Pay is banked with every delivery and buys upgrades (`src/sim/kit.ts`): quieter package, longer wall runs, higher drops, slower trace, drones that give up sooner, one more chance. They work in the heist alone, and none changes how far you jump or how fast you run. There are four nights (`NIGHTS` in `config.ts`), each opened by finishing the one before: more drones (six at most), longer deliveries, more beeps, better pay. The drones never get faster than a sprint.
4. More courses, and the daily. The fourth, **The needle** (`src/sim/needle.ts`), is for experts: ten legs of under 8 s, a checkpoint before each, a quick reset, and key presses with about 0.13 to 0.18 s of room (`tests/needle.test.ts` holds it to that). The third, **The stack**, tries out harder moves: a chimney climbed by turning and kicking from face to face, a turn-kick straight out of a wall run, and gaps that only speed will clear (`fast` marks where, and the speed bar shows how much). Ledge grabs reach far, so a gap needs a lower landing to tell a sprint from real speed. The owner likes them: they are in the district (five ways across, each with a packet on it or worth its own time, used by the heist too), in Endless (24 moves now) and at the end of every course, with wall runs that go on round corners (`round` in `player.ts`: you have to turn into the corner).
