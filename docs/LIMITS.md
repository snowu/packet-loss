# The limits

Every number here is measured by playing the real movement code (`tests/lab.ts`), and a test fails if the game and this page disagree. Do not edit it by hand: run `npm run limits`.

Metres and seconds. A sprint is 10 m/s, which the game shows as 36 km/h.

## Leaps

The widest gap you can clear. **Limit**: one perfect press does it. **Fair**: any press within a tenth of a second does it. Both count catching the ledge.

| Speed as you leave | 1 m up | level | 2 m down | 4 m down |
| --- | --- | --- | --- | --- |
| 6.2 m/s (22 km/h) | 8.0 / 7.4 | 8.5 / 8.0 | 9.4 / 8.9 | 10.2 / 9.7 |
| 8 m/s (29 km/h) | 9.2 / 8.5 | 9.8 / 9.1 | 10.9 / 10.2 | 11.8 / 11.0 |
| 10 m/s (36 km/h) | 11.3 / 10.4 | 12.1 / 11.2 | 13.4 / 12.5 | 14.5 / 13.6 |
| 11.6 m/s (42 km/h) | 13.0 / 12.0 | 13.9 / 12.9 | 15.5 / 14.4 | 16.8 / 15.7 |
| 12.6 m/s (45 km/h), out of a slide | 13.6 / 12.6 | 14.6 / 13.6 | 16.3 / 15.2 | 17.7 / 16.7 |
| 14.5 m/s (52 km/h), out of a slide | 15.5 / 14.5 | 16.7 / 15.5 | 18.7 / 17.5 | 20.4 / 19.2 |

To land a level sprint leap on your feet, without catching the edge: 9.9 / 9.0.

## Heights

| What | Metres |
| --- | --- |
| Walked up without a press | 0.45 |
| Vaulted, at most | 1.4 |
| A tapped jump rises | 0.91 |
| A held jump rises | 1.53 |
| A held jump out of a slide rises | 1.37 |
| Highest ledge from a tapped jump | 3.24 |
| Highest ledge from a held jump, without climbing | 3.86 |
| Highest ledge by running up the wall | 5.82 |
| Deepest drop without a roll | 5.1 |
| Deepest drop with a roll | no limit |

## Walls

| Speed in | Lasts | Carries you | Ends, against where it began |
| --- | --- | --- | --- |
| 6.2 m/s | 1.55 s | 13.5 m | -0.1 m |
| 8 m/s | 1.55 s | 14.4 m | -0.1 m |
| 10 m/s | 1.55 s | 15.5 m | -0.1 m |
| 12 m/s | 1.55 s | 18.6 m | -0.1 m |

- Steepest angle that still becomes a wall run: 66° off the line of the wall. Steeper, and you climb it.
- Widest street you can kick across, wall to wall: 8.8 m. With a turn, to a roof level with the one you left: 11.4 m.
- Outside corners: turn into them as early as you like, and up to 0.10 s after the wall ends. 3 corners in one run at most.
- The same wall takes you twice in one flight, the second time with half the lift. Landing, a cable, or another wall resets it.

## Timing

How long each press has.

| Press | Room |
| --- | --- |
| Jump, after running off an edge | 0.13 s |
| Jump, before landing | 0.16 s |
| Kick, after the wall ends | 0.16 s |
| Clean vault at 8 m/s | 0.16 s |
| Clean vault at 10 m/s | 0.18 s |
| Clean vault at 11.6 m/s | 0.19 s |
| Roll, before landing | 0.34 s |

## Speed

- Run: 10 m/s. A clean vault adds up to 0.9, as far as 11.6. A lazy one, without the press, keeps 86%.
- Slide: from a sprint it starts at 11.7 and carries you 30.3 m on the flat. It adds speed again 0.9 s after the last one ended.
- Catching a ledge keeps 80%. A bad landing keeps 35%, and slows you for 0.5 s. Nothing takes you past 14.5.

## What follows what

A press is never lost: in the middle of a vault, a pull-up or a roll it waits for the end, and the last one pressed wins. Only Jump in the first 0.08 s of a vault is different: it makes the vault a clean one. A kick in the middle of a turn goes where the turn is going.

| While | Jump | Slide | Turn |
| --- | --- | --- | --- |
| Running | jump, at once | slide, at once | turn round, at once |
| Sliding | jump, at once | nothing | turn round, at once |
| Vaulting | jump, when it ends (0.12 s later here) | slide, when it ends (0.12 s later here) | turn round, at once |
| Rolling | jump, when it ends (0.24 s later here) | slide, when it ends (0.24 s later here) | turn round, at once |
| In the air | nothing | legs up, and a slide if still held on landing | turn round, at once |
| On a wall | kick off, at once | let go, at once | turn round, at once |
| Up a wall | kick off, at once | let go, at once | turn round, at once |
| Pulling up | jump, when it ends (0.24 s later here) | slide, when it ends (0.24 s later here) | turn round, at once |
| On a cable | let go, at once | let go, at once | turn round, at once |

## The courses, press by press

How much room each press on the way leaves, sooner and later added up, with everything else done well. Counted up to half a second. These are the tightest.

| Course | Presses | Under 0.1 s | Under 0.2 s | The five tightest |
| --- | --- | --- | --- | --- |
| The way down | 13 | 0 | 0 | jump near The wall 0.37; slide near The cable 0.45; slide near The glass 0.45; slide near The gap 0.47; jump near The gap 0.48 |
| Rooftops | 38 | 0 | 0 | jump near Two walls 0.33; jump near Glass 0.33; jump near Long drop 0.33; jump near Climb 0.35; jump near Corner 0.37 |
| The works | 13 | 0 | 0 | jump near Intake 0.35; jump near The pens 0.37; jump near The works 0.47; slide near Start 0.47; slide near Intake 0.47 |
| The works, high way | 20 | 0 | 0 | jump near Start 0.28; vault near The pens 0.32; jump near Intake 0.35; jump near The fans 0.37; jump near Start 0.42 |
| The towers | 27 | 0 | 0 | jump near Long roof 0.33; jump near Start 0.33; jump near Long roof 0.37; jump near Crown 0.37; climb and kick near Corners 0.37 |
| The towers, short ways | 13 | 0 | 2 | jump near Shelf 0.17; jump near Shelf 0.20; jump near Long roof 0.33; jump near Shelf 0.35; climb and kick near Shelf 0.38 |
| The stack | 13 | 0 | 1 | jump near The gap 0.13; jump near The glass 0.28; slide near The gap 0.37; jump near The chimney 0.37; jump near The glass 0.37 |
| The spiral | 24 | 0 | 0 | jump near The gap 0.37; jump near The terrace 0.38; jump near The mast 0.38; jump near The first side 0.40; slide near The terrace 0.42 |
| The spiral, straight up | 10 | 0 | 0 | turn and kick near The first side 0.37; jump near The terrace 0.38; climb and kick near The step 0.38; jump near The billboard 0.38; climb and kick near The mast 0.38 |
| The beacon | 28 | 0 | 0 | jump near The canyon 0.38; jump near The far side 0.38; jump near The west wall 0.38; jump near The pads 0.38; jump near The second lap 0.38 |
| The beacon, straight up | 13 | 0 | 0 | jump near The canyon 0.27; climb and kick near The shoulder 0.35; climb and kick near The mast 0.37; jump near The canyon 0.38; climb and kick near The frame 0.38 |
| The relay | 24 | 0 | 0 | jump near The mains 0.23; jump near The plant 0.27; jump near The glass 0.33; jump near The turn 0.33; jump near Both walls 0.35 |
| The relay, short way | 25 | 0 | 0 | jump near The mains 0.23; jump near The plant 0.27; jump near The corners 0.30; jump near The glass 0.33; jump near The turn 0.33 |
| The needle | 23 | 0 | 8 | jump near The edge 0.13; jump near The glass 0.13; jump near The dive 0.15; jump near The bar 0.17; jump near The wall 0.17 |
| Dead air | 39 | 8 | 11 | jump near Four clean 0.07; jump near The stones 0.07; jump near The corners 0.07; jump near Side to side 0.08; let go near Glass and wire 0.08 |
