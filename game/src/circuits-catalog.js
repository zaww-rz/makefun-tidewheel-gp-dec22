// circuits-catalog.js — the 12 seeded circuits (3 biomes x 4 layouts),
// their palettes, and the 8-kart roster. Data only; building lives in
// track-builder.js, drawing in render-track.js / kart-art.js.

export const LAPS_PER_RACE = 3;
export const KARTS_PER_RACE = 8;

/**
 * A biome is a full palette: sky, sea, road, rumble strips, ground bands,
 * causeway sand/water and the roadside props that dress the circuit.
 */
export const BIOMES = {
  coral: {
    id: 'coral',
    label: 'Coral Coast',
    skyTop: '#2e7fc2',
    skyMid: '#79c7e3',
    skyLow: '#cdeef7',
    sun: '#fff3b0',
    sea: '#1b8fb5',
    seaFoam: '#bdeef7',
    mountainFar: '#5d8fb8',
    mountainNear: '#3f7d6b',
    roadA: '#4c565e',
    roadB: '#454f57',
    lane: '#f4f7f5',
    rumbleA: '#e64545',
    rumbleB: '#f7f3ea',
    groundA: '#69b56b',
    groundB: '#5da862',
    sand: '#f2dd9e',
    sandWet: '#d9bd76',
    flood: '#2fa8c9',
    props: ['palm', 'palm', 'coral', 'lamp', 'banner', 'rock'],
  },
  lagoon: {
    id: 'lagoon',
    label: 'Moon Lagoon',
    skyTop: '#274b8f',
    skyMid: '#5f8fd0',
    skyLow: '#f2c99a',
    sun: '#ffd9a0',
    sea: '#1668a8',
    seaFoam: '#a8dcf2',
    mountainFar: '#4a5f9e',
    mountainNear: '#33526e',
    roadA: '#3f4754',
    roadB: '#39414d',
    lane: '#ffe9b8',
    rumbleA: '#2ec4b6',
    rumbleB: '#f7f3ea',
    groundA: '#4f9e8f',
    groundB: '#468c7e',
    sand: '#eed9a8',
    sandWet: '#cfb47c',
    flood: '#1f86c4',
    props: ['lamp', 'coral', 'palm', 'banner', 'rock', 'lamp'],
  },
  ember: {
    id: 'ember',
    label: 'Ember Dunes',
    skyTop: '#7a4a9e',
    skyMid: '#e07856',
    skyLow: '#ffd9a3',
    sun: '#ffe9b0',
    sea: '#c96f4a',
    seaFoam: '#ffd9a3',
    mountainFar: '#8a5570',
    mountainNear: '#6e4453',
    roadA: '#5a4a44',
    roadB: '#52423d',
    lane: '#fff1d6',
    rumbleA: '#f2a03d',
    rumbleB: '#3b2d33',
    groundA: '#d99a5b',
    groundB: '#cb8a4e',
    sand: '#f7cf8e',
    sandWet: '#dda964',
    flood: '#3d9db8',
    props: ['cactus', 'rock', 'banner', 'lamp', 'cactus', 'rock'],
  },
};

/**
 * Layout templates: sequences of [curve, hill] sections. Curve sign is the
 * bend direction (+ right), magnitude 0..6. track-builder stretches each
 * section over seeded lengths, so the same layout feels different per seed
 * while keeping its character (sweeper, hairpins, esses, coastal climb).
 */
export const LAYOUTS = {
  sweeper: {
    id: 'sweeper',
    label: 'Grand Sweeper',
    sections: [
      [0, 0], [2, 1], [3, 2], [0, 0], [-2, -1], [-3, 0],
      [0, 2], [4, 0], [2, -2], [0, 0], [-4, 1], [-2, 0],
    ],
  },
  hairpins: {
    id: 'hairpins',
    label: 'Hairpin Steps',
    sections: [
      [0, 1], [5, 0], [0, -1], [-5, 0], [0, 2], [4, 1],
      [-4, -1], [0, 0], [6, 0], [0, -2], [-5, 1], [2, 0],
    ],
  },
  esses: {
    id: 'esses',
    label: 'Tidewater Esses',
    sections: [
      [2, 0], [-2, 1], [3, -1], [-3, 0], [2, 2], [-2, -2],
      [4, 0], [-4, 1], [0, 0], [3, -1], [-3, 2], [0, 0],
    ],
  },
  climb: {
    id: 'climb',
    label: 'Lighthouse Climb',
    sections: [
      [0, 3], [2, 3], [3, 2], [0, -3], [-3, -2], [0, 0],
      [4, 2], [2, 3], [-2, -3], [-4, 0], [0, 1], [2, -1],
    ],
  },
};

/** The 12 circuits: every biome paired with every layout, each named. */
export const CIRCUITS = [
  { id: 'coral-cay', name: 'Coral Cay GP', biome: 'coral', layout: 'sweeper', seed: 1101 },
  { id: 'kelp-hairpins', name: 'Kelp Hairpins', biome: 'coral', layout: 'hairpins', seed: 1102 },
  { id: 'causeway-esses', name: 'Causeway Esses', biome: 'coral', layout: 'esses', seed: 1103 },
  { id: 'lighthouse-climb', name: 'Lighthouse Climb', biome: 'coral', layout: 'climb', seed: 1104 },
  { id: 'moonlagoon-ring', name: 'Moonlagoon Ring', biome: 'lagoon', layout: 'sweeper', seed: 2201 },
  { id: 'conch-steps', name: 'Conch Steps', biome: 'lagoon', layout: 'hairpins', seed: 2202 },
  { id: 'starfish-esses', name: 'Starfish Esses', biome: 'lagoon', layout: 'esses', seed: 2203 },
  { id: 'tidepool-ascent', name: 'Tidepool Ascent', biome: 'lagoon', layout: 'climb', seed: 2204 },
  { id: 'ember-dune-gp', name: 'Ember Dune GP', biome: 'ember', layout: 'sweeper', seed: 3301 },
  { id: 'anchor-hairpins', name: 'Anchor Hairpins', biome: 'ember', layout: 'hairpins', seed: 3302 },
  { id: 'mirage-esses', name: 'Mirage Esses', biome: 'ember', layout: 'esses', seed: 3303 },
  { id: 'sunset-causeway', name: 'Sunset Causeway', biome: 'ember', layout: 'climb', seed: 3304 },
];

/**
 * The roster: the player plus 7 rivals, each a distinct colour pair, helmet
 * and driving skill (top-speed factor + how cleanly they hold a line).
 * Index 0 is always the player.
 */
export const RACERS = [
  { name: 'YOU · Pip', short: 'PIP', body: '#ffd23f', trim: '#1d3557', helmet: '#e64545', skill: 1.0 },
  { name: 'Marina', short: 'MAR', body: '#2ec4b6', trim: '#083b4c', helmet: '#f7f3ea', skill: 0.965 },
  { name: 'Bram', short: 'BRA', body: '#e64545', trim: '#3b2d33', helmet: '#ffd23f', skill: 0.955 },
  { name: 'Suki', short: 'SUK', body: '#f28bb4', trim: '#5b2a86', helmet: '#ffffff', skill: 0.95 },
  { name: 'Otto', short: 'OTT', body: '#4361ee', trim: '#f7f3ea', helmet: '#2ec4b6', skill: 0.94 },
  { name: 'Fern', short: 'FER', body: '#57cc5e', trim: '#14532d', helmet: '#f2a03d', skill: 0.93 },
  { name: 'Vex', short: 'VEX', body: '#7b2cbf', trim: '#10002b', helmet: '#e0aaff', skill: 0.92 },
  { name: 'Sol', short: 'SOL', body: '#f4842c', trim: '#7f4f24', helmet: '#4361ee', skill: 0.905 },
];

/** Menu key labels for circuit slots 0..11. */
export const CIRCUIT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
