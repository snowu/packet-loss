# The plan

Packet Loss is a first-person game. It began as a 2D runner, which was removed on 2026-12-26 at the owner's word; it is still in the git history.

Decided by the owner: movement matters most (smooth, never clunky); Mirror's Edge is the reference; three.js stays, because it has no lag on a phone; environments are simple but must look superb.

## Courses by hand

Courses are made by hand, easy to expert, in this order on the menu: The way down (`src/sim/down.ts`, every basic move once, every press at least a third of a second), Rooftops, The works (`src/sim/works.ts`, plant on the roofs: a low way through it and a quicker high one over the big units), The towers, The stack, The spiral (`src/sim/spiral.ts`, one tower and the only way is up: a plain way that winds round it four times, and four ways straight up it that skip whole sides; with `climb` set, reaching a checkpoint counts for all those before it, so any way up is a good one), The beacon (`src/sim/beacon.ts`, a taller tower in three parts, with a canyon, pads and a mast whose quick ways run into each other), The relay (`src/sim/relay.ts`, every move runs straight into the next, presses of a fifth of a second and up, one shortcut), The needle. Endless stays the only generated one. Past them all, Dead air (`src/sim/deadair.ts`): seven legs of chained moves over nothing, where one weak press early on makes the last gap too far. The owner asked for "UNBELIEVABLY hard but always doable".

## The rival

On every course of ours you can run against your best run, the rival, or nobody. The rival (`src/sim/rival.ts`) is the bot on the way with every cut, worked out afresh when a course opens, so it never goes out of date. Racing, it runs to the clock and the splits compare with it. Showing the way, it stays about a second ahead, waits for you with its feet on the ground, comes back when you fall, and rejoins you if you went another way. It wears a yellow courier's jacket because it keeps gold pace, and must never be red. Your best run is the same runner as blue light. The body (`src/view/runner.ts`) is one skin over a skeleton, shaped by formula when first needed; `src/view/figure.ts` poses it from what the runner was really doing (`src/sim/act.ts`). Nobody leaves a trail behind them: the owner thought it looked weird.

## The course builder

On a computer, the menu has a course builder (`src/edit/`). A course is a list of pieces (`src/sim/plan.ts`), kept in the browser, and `compile` turns it into a world the ordinary rules run in. `src/view/plain.ts` draws it as bare shapes. Any course of ours can be opened in it and changed. **Copy as text** gives the whole course as one line: that is how a course made there gets to be built into the game.

## The look

Decided by the owner: not a copy of Mirror's Edge but cyberpunk rooftops, with neon, weather and stormy nights; proper hands, animation and modelled shapes. More detail is wanted still. It must stay free of lag on a phone: about 640,000 triangles and 270 draw calls at worst there now.

## Precision

The owner wants "a very precise game of skill and execution", with the limits of every move and what follows what defined very well. [LIMITS.md](LIMITS.md) holds them, measured from the game and checked by a test. Three rules came of it: a press is never lost, Jump pressed just as a vault begins still makes it a clean one, and a kick in the middle of a turn goes where the turn is going. As built, the courses are forgiving: nothing on the main way through Rooftops or The towers has less than a fifth of a second of room, and nearly all of it has a third.

## Order (proposed)

1. Look: neon city, storm, wet roofs, sculpted hands, clad red walls, four kinds of roof and a jointed body are in. Next: whatever looks cheapest in play.
2. Controls: on a phone the view looks ahead by itself (`src/sim/guide.ts`), and the look is slow for aiming and fast for a flick (`src/sim/swipe.ts`). Next: tune both by how they feel in the hand.
3. Modes:
   - **Free run:** an endless city (`src/sim/city.ts`), new each time, made of twenty-four hand-made blocks (`src/sim/blocks.ts`) turned, mirrored and set at different heights, in three parts of town built each in its own way, with one or two ways over every avenue. Packets, delivery rings and up to three drones near you, no clock. Caught, you go back to the nearest ring and lose what you carry; a fall costs only time. The first district (`src/sim/district.ts`) is now only the Heist's.
   - **Drones:** the owner likes them: "it's fun". They chase, and give up once they have lost sight of you for a few seconds. No fighting.
   - **Endless:** in (`src/sim/endless.ts`): a course that builds itself out of 32 proven moves, dealt so that none comes round too often and the riskier ones turn up as you go. Eight of them are chains taken from the hard courses, from 500 m on: 2% of the moves at first, some 40% past 5 km. It gets harder quickly up to 1,800 m and slowly up to 5,000 m (`hard` and `deep` in `endless.ts`: wider gaps, narrower beams, less roof to breathe on), with room of 0.2 s or more on nearly every press, drawn a small step a frame. A fall ends it, and so does the swarm. The owner's rule: the swarm must never be fast enough to catch a clean run, only fast enough to leave little room for mistakes. `SWARM.fast` stays below a clean run's pace (about 10.3 m/s), and the tests check it.
   - **Heist:** in (`src/sim/heist.ts`): six deliveries over the district in a storm. Choose the plain package or the awkward one that pays more; it calls out your position every few seconds and the nearest drones come to look. Extra pay for speed and for a contract; falls cost a share, a catch costs the package, and a second catch ends it. Drones go from two to four. Pay is banked with every delivery and buys upgrades (`src/sim/kit.ts`): quieter package, longer wall runs, higher drops, slower trace, drones that give up sooner, one more chance. They work in the heist alone, and none changes how far you jump or how fast you run. There are four nights (`NIGHTS` in `config.ts`), each opened by finishing the one before: more drones (six at most), longer deliveries, more beeps, better pay. The drones never get faster than a sprint.
4. More courses, and the daily. The fourth, **The needle** (`src/sim/needle.ts`), is for experts: ten legs of under 8 s, a checkpoint before each, a quick reset, and key presses with about 0.13 to 0.18 s of room (`tests/needle.test.ts` holds it to that). The third, **The stack**, tries out harder moves: a chimney climbed by turning and kicking from face to face, a turn-kick straight out of a wall run, and gaps that only speed will clear (`fast` marks where, and the speed bar shows how much). Ledge grabs reach far, so a gap needs a lower landing to tell a sprint from real speed. The owner likes them: they are in the district (five ways across, each with a packet on it or worth its own time, used by the heist too), in Endless and at the end of every course, with wall runs that go on round corners (`round` in `player.ts`: you have to turn into the corner).
