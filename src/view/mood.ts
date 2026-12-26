// What kind of night it is. Each place has its own: colours, weather and light. The palettes grew out of the 2D game's districts.

export interface Mood {
  name: string
  sky: [number, number, number, number] // horizon to overhead
  cloud: [number, number] // lit from below, and its dark side
  clouds: number
  haze: number; thick: number // what distance fades to, and how fast
  deep: number // the glow of the street
  key: number; keyPower: number; keyDir: [number, number, number]
  over: number; under: number; fill: number // soft light from the sky and from the city
  disc: { at: [number, number, number]; size: number; color: number; halo: number }
  stars: number
  walls: number[]; roof: number; prop: number
  lit: [number, number, number, number]; windows: number // share of windows lit
  neon: number[]
  rim: number
  /** rain at its heaviest, and in a lull */
  rain: number; lull: number; storm: number; wet: number
  bloom: number; exposure: number
}

export const MOODS: Record<string, Mood> = {
  /** Kowloon Night, with a storm over it */
  storm: {
    name: 'Storm', sky: [0x5b2a86, 0x33256b, 0x1a1b4a, 0x0b0f2c], cloud: [0x7a4aa8, 0x10122f], clouds: 1,
    haze: 0x352a6c, thick: 0.0062, deep: 0xd8318f,
    key: 0x9fc4ff, keyPower: 2.3, keyDir: [0.5, 0.72, 0.48], over: 0x6f7fe0, under: 0x9a3f9c, fill: 2.1,
    disc: { at: [0.42, 0.42, -0.8], size: 0.036, color: 0xdff4ff, halo: 0.5 }, stars: 0,
    walls: [0x4a4478, 0x3d3a6b, 0x55498a, 0x384a78, 0x5c4080], roof: 0x6c68a0, prop: 0x625c92,
    lit: [0xff5fb4, 0x43e6ff, 0xffd873, 0xfff0cf], windows: 0.4,
    neon: [0x29f3ff, 0xffd23d, 0xb5ff4d, 0xff3fb4, 0x9a6bff], rim: 0x2fd8ea,
    rain: 1, lull: 0.22, storm: 1, wet: 1, bloom: 0.75, exposure: 1.12,
  },
  /** Neon Dusk: the sun going down behind the towers, roofs still wet */
  dusk: {
    name: 'Dusk', sky: [0xffb35c, 0xd9559e, 0x6a2a9a, 0x1f1450], cloud: [0xff8a86, 0x5a2168], clouds: 0.6,
    haze: 0x8c3f96, thick: 0.0046, deep: 0xff9a4a,
    key: 0xffb27a, keyPower: 3, keyDir: [-0.72, 0.42, -0.55], over: 0x9a62d0, under: 0xc0589a, fill: 1.9,
    disc: { at: [-0.72, 0.15, -0.55], size: 0.1, color: 0xffe08a, halo: 1.1 }, stars: 0.5,
    walls: [0x6a4a80, 0x553f74, 0x7b5388, 0x4a4a80, 0x8a4f78], roof: 0x7a5f96, prop: 0x7a5c90,
    lit: [0xff6fb8, 0x55f0ff, 0xffd873, 0xfff0cf], windows: 0.34,
    neon: [0x29f3ff, 0xffe14d, 0xb98bff, 0xff4fb0, 0x7dffcf], rim: 0xffa6d2,
    rain: 0.4, lull: 0, storm: 0, wet: 0.7, bloom: 0.65, exposure: 1.02,
  },
  /** Blackout: the grid is down, and what light there is belongs to somebody */
  dark: {
    name: 'Blackout', sky: [0x3a4a9e, 0x1e2a68, 0x10183f, 0x070a20], cloud: [0x4c5fae, 0x0a0d24], clouds: 0.75,
    haze: 0x26326f, thick: 0.0062, deep: 0x3a56e0,
    key: 0xb9ccff, keyPower: 2.6, keyDir: [-0.55, 0.68, -0.48], over: 0x5e78d8, under: 0x5a58b8, fill: 2.5,
    disc: { at: [-0.62, 0.4, -0.68], size: 0.045, color: 0xf0f4ff, halo: 0.6 }, stars: 0.8,
    walls: [0x3c4468, 0x333a5e, 0x464c74, 0x30446a, 0x443f6a], roof: 0x6a75a4, prop: 0x68739f,
    lit: [0x7de8ff, 0xffd27a, 0xbfa0ff, 0xfff0cf], windows: 0.13,
    neon: [0x29f3ff, 0x8f7bff, 0xffd23d, 0x5aa2ff, 0xd98bff], rim: 0x6fa0ff,
    rain: 0.6, lull: 0, storm: 0, wet: 0.9, bloom: 0.75, exposure: 1.2,
  },
  /** Nowhere at all: where courses are made */
  void: {
    name: 'Void', sky: [0x2a2d62, 0x1b1d48, 0x11122f, 0x0a0a1e], cloud: [0x2a2d62, 0x11122f], clouds: 0,
    haze: 0x1d1f4a, thick: 0.0042, deep: 0x1d1f4a,
    key: 0xdfe6ff, keyPower: 2.4, keyDir: [0.45, 0.8, 0.4], over: 0x8d96e8, under: 0x4a4488, fill: 2.3,
    disc: { at: [0.4, 0.4, -0.8], size: 0, color: 0xffffff, halo: 0 }, stars: 0.35,
    walls: [0x5c62a0, 0x5c62a0, 0x5c62a0, 0x5c62a0, 0x5c62a0], roof: 0x5c62a0, prop: 0x8b86bd,
    lit: [0xffffff, 0xffffff, 0xffffff, 0xffffff], windows: 0,
    neon: [0x29f3ff, 0x8f7bff, 0xffd23d, 0x5aa2ff, 0xd98bff], rim: 0x2fe9f5,
    rain: 0, lull: 0, storm: 0, wet: 0, bloom: 0.35, exposure: 1.1,
  },
  /** Acid Rain */
  acid: {
    name: 'Acid rain', sky: [0x5d9a55, 0x2f6a50, 0x174038, 0x0a1f20], cloud: [0x6fae66, 0x0f2a24], clouds: 1,
    haze: 0x2c5550, thick: 0.0072, deep: 0x9dff3a,
    key: 0xc8ffd8, keyPower: 2.1, keyDir: [0.4, 0.78, 0.48], over: 0x86b0b8, under: 0x7f9a5a, fill: 2,
    disc: { at: [0.4, 0.4, -0.8], size: 0, color: 0xd9ffd0, halo: 0.25 }, stars: 0,
    walls: [0x56626a, 0x4a5563, 0x606c6e, 0x465a70, 0x6a685e], roof: 0x74808a, prop: 0x6c7884,
    lit: [0xc4ff6a, 0x50f5d0, 0xffe27a, 0xfff6cf], windows: 0.36,
    neon: [0xb5ff4d, 0x3ff5c8, 0xffe14d, 0x58c8ff, 0xd78bff], rim: 0x8dffb0,
    rain: 1, lull: 0.15, storm: 0.4, wet: 1, bloom: 0.7, exposure: 1.1,
  },
}
