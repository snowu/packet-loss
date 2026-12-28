// Every number worth tuning. Metres, seconds, radians.
export const DT = 1 / 120

export const BODY = {
  radius: 0.34,
  height: 1.8,
  low: 0.9, // sliding or crouched
  eye: 1.64,
  eyeLow: 0.72,
  tuck: 0.45, // how far the legs come up when you hold Slide in the air
  step: 0.45, // ledges this low are simply walked up, on the ground or landing
}

export const RUN = {
  top: 10, // sprint, reached after a couple of seconds
  easy: 6.2, // reached almost at once
  side: 6, // strafing and backing up
  punch: 30, // acceleration up to `easy`
  build: 0.95, // how fast the rest of the speed builds
  brake: 26,
  turn: 9.5, // how fast momentum swings round to where you steer
  scrub: 0.9, // speed lost while it swings
  max: 14.5, // nothing takes you past this
  spill: 0.55, // how fast speed above `top` bleeds away
}

export const AIR = {
  jump: 7.7,
  up: 19, // gravity while rising with jump held
  cut: 36, // gravity while rising with jump released
  down: 25,
  terminal: 40,
  steer: 15,
  floor: 7, // steering alone can bring you to this speed
  coyote: 0.13,
  buffer: 0.16,
}

export const VAULT = {
  max: 1.4, // anything lower than this is vaulted
  lead: 0.17, // seconds of running ahead that it starts from
  timed: 0.27, // pressing jump inside this lead is a clean vault
  late: 0.08, // and so is pressing it this soon after it has begun
  cleanBoost: 0.9,
  lazyKeep: 0.86,
}

export const GRAB = { reach: 2.35, near: 0.32, keep: 0.8, min: 5 }

export const CLIMB = { speed: 6.6, gravity: 11, hang: 0.55, off: 7.6, up: 7.3 }

export const WALL = {
  reach: 0.5,
  minSpeed: 4.2,
  speed: 9.6,
  lift: 2.9,
  gravity: 4.7,
  time: 1.55,
  off: 5.6,
  up: 7.1,
  lock: 0.35,
  coyote: 0.16,
  bend: 0.8, bends: 3, face: 2.2, // round a corner: how tight, how many in one go, and how long the next face must be
  steer: 0.25, again: 1.05, lift2: 2.2, // how much you must turn into it, the time it leaves you at least, and the lift
}

export const SLIDE = { min: 0.42, boost: 1.7, again: 0.9, drag: 2.3, steer: 1.9, slope: 17, jump: 7.3 }

export const LAND = { hard: 16, window: 0.34, roll: 0.55, free: 0.3, stun: 0.5, keep: 0.35 }

export const ZIP = { catch: 1.15, hand: 2.15, min: 8, top: 17, accel: 9, up: 5.6 }

/** A cable that goes up: a hoist, which winches you at its own pace. */
export const HOIST = { steep: 0.2, speed: 13, pull: 26, catch: 1.8 }

/** The air over a big fan: how fast it carries you up and how hard it takes hold, how fast you drift in it, and from `lip` under the top of it, out of it. */
export const FAN = { up: 13, lift: 55, drift: 4.5, out: 9, hold: 7, lip: 2.3, start: 4 }

export const PAD = { up: 11.6, boost: 0.8 }

/** The view turning by itself (see guide.ts). */
export const GUIDE = {
  min: 3.2, ahead: 0.55, // how far along the way it looks: metres, plus seconds of running
  corner: 0.45, // how much less of that it sees round a right angle
  pull: 4.6, turn: 3.4, // how keenly it turns, and the fastest it may
  start: 26, // the most its turning may quicken, a second
  nod: 2.6, up: 0.45, down: -0.5, // the same for looking up and down
  lane: 0.8, // this far to the side of the line is as good as on it
  lean: 0.24, // how much it faces a wall you are about to run along
  near: 5, far: 9, // further off than this, you are going your own way
  touch: 0.02, // look this much yourself, in radians, and it lets go
  rest: 0.6, back: 0.7, // then waits, at most this long, and takes this long to come back
}

/** Looking with a thumb (see swipe.ts). Speeds are in screen pixels a second, of which there are some 160 to the inch. */
export const SWIPE = {
  fine: 0.0036, slow: 90, // radians a pixel when aiming
  far: 0.0125, quick: 1300, // and when flicking round
  smooth: 0.03,
  nod: 0.8, arc: 0.35, // up and down counts for less, least of all in a sideways swipe
  button: 12, // a thumb pressing a button may wobble this far
}

/** Security drones (see drone.ts). */
export const DRONE = {
  stroll: 5, sweep: 1.1, idle: 1.3, ahead: 5, lean: 4, wide: 0.3, bored: 2.2, // on patrol: speed, how the light swings, how fast it turns, where it falls, how broad it is, and how soon it looks elsewhere
  speed: 7.2, push: 11, climb: 0.15, // a sprint outruns it
  stand: 6.5, above: 4.6, // where it likes to hang, chasing
  range: 19, cone: 0.23, // the light: how far, and half how wide
  turn: 2.3, // how fast the light can follow: cut across close by, and it slips off you
  notice: 0.25, pause: 0.6, // a moment in the light is nothing; then it stops, and you have this long
  guess: 0.7, slip: 0.5, giveUp: 3.4, blind: 1.5, look: 2.5,
}
/** How a chase adds up. Shares of the meter a second. */
export const TRACE = { still: 0.42, sprint: 0.11, drain: 0.13, calm: 0.4 }

/** Data packets: how close you have to come, to the side and above your feet. */
export const PACKET = { reach: 1.5, up: 2.6 }

/** The heist (see heist.ts). Money is in creds. */
export const HEIST = {
  strikes: 2, // how often they can catch you before it is over
  pay: 100, hard: 180, rise: 0.25, // for the plain package, for the awkward one, and how much more each job
  fast: 0.5, terms: 0.5, dent: 0.2, // shares of the pay: for speed, for the contract, and lost with each fall
  near: 22, far: 62, // how far off packages turn up
  grace: 8, pace: 4.4, // time for the fast pay
  first: 1.2, ping: 8, pingRise: 0.7, pingLeast: 4.5, // seconds between calls, shorter each job
  floor: 0.04,
}
/** The nights, each opened by finishing the one before. The drones never get any faster: a sprint must always outrun them. */
export interface Night { name: string; length: number; drones: number; most: number; trip: number; call: number; send: number; look: number; pay: number }
export const NIGHTS: Night[] = [
  // jobs, drones at first and at most, shortest delivery, seconds off between calls, how many answer one, how long they look for you, and the pay
  { name: 'Quiet night', length: 6, drones: 2, most: 4, trip: 45, call: 0, send: 1, look: 1, pay: 1 },
  { name: 'Busy night', length: 6, drones: 3, most: 5, trip: 58, call: 0.8, send: 1, look: 1.15, pay: 1.3 },
  { name: 'Manhunt', length: 7, drones: 4, most: 6, trip: 68, call: 1.4, send: 2, look: 1.3, pay: 1.6 },
  { name: 'Lockdown', length: 8, drones: 5, most: 6, trip: 76, call: 2, send: 2, look: 1.5, pay: 2 },
]

/** The endless course (see endless.ts). Distances are metres along the way. */
export const ENDLESS = {
  hard: 1800, deep: 5000, // the first climb in difficulty ends here, and the second there
  ahead: 760, behind: 230, // how much of it exists at once
  part: 85, // it is built in pieces about this long
}
/** The swarm. A clean run averages about 10 m/s, so it can never catch one: it only takes what mistakes give it. */
export const SWARM = {
  lead: 46, tight: 26, last: 22, // the most room you can have: at first, once it is hard, and at the very end
  slow: 6.8, fast: 9, // how fast it closes
  climb: 0.15, // the share of that it keeps up while you go up a wall
  start: 1.5, // it gives you this long to get going
}

/** The rival (see rival.ts). Showing the way, it starts `lead` seconds ahead, slows down once you are `far` metres behind, waits when you are `lost`, and will not leave on a jump or a cable until you are within `hold`. */
export const RIVAL = { every: 0.05, lead: 0.9, close: 7, far: 11, hold: 14, lost: 17, near: 6, beside: 1.2, stays: 3 } // in the city's races: how far to your side it lines up, and how long it stands about after

/** Races in the city. `medals`: how much longer than the bot you may take, never having seen the way. `chunk`: steps of it worked out at a time. `budget`: milliseconds a frame for that. `least` and `most`:
 * seconds the bot may need. `share`: of the blocks that have one. `near`: from how far off it is worked out. `over`: it ends by itself at this much more than bronze. */
export const RACE = { medals: [1.15, 1.4, 1.9], chunk: 15, budget: 0.9, least: 14, most: 50, share: 0.35, near: 130, ring: 2.2, reach: 2.7, over: 1.5 }
