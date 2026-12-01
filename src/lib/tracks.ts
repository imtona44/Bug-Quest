import type { PlanetFeature } from './planet';

export const TRACKS = [
  { id: 'basics', world: 1, label: 'Start Here', blurb: 'How the web works, in plain words.' },
  { id: 'client-side', world: 2, label: 'Client-Side Tricks', blurb: "Bugs that fool the victim's browser." },
  { id: 'injection', world: 3, label: 'Injection', blurb: 'Bugs where your text turns into code.' },
  { id: 'server-side', world: 4, label: 'Server-Side', blurb: 'Bugs that make the server do the attacker’s errands.' },
  { id: 'logic', world: 5, label: 'Logic & Access', blurb: 'Bugs in the rules, not the code.' },
  { id: 'method', world: 6, label: "The Hunter's Method", blurb: 'Finding bugs and reporting them well.' },
] as const;

export type TrackId = (typeof TRACKS)[number]['id'];
export const TRACK_IDS = TRACKS.map((t) => t.id) as [TrackId, ...TrackId[]];

/** Three tones per world (shadow, mid, light), indexed by `world - 1`. */
export const WORLD_PALETTES: [string, string, string][] = [
  ['#1b625c', '#3f8f87', '#7fd1c7'],
  ['#7a5a00', '#c4912b', '#ffcf4a'],
  ['#5a1a10', '#8a2a1a', '#c4412b'],
  ['#3b3557', '#6f6894', '#b9b2d4'],
  ['#8f8466', '#c9bfa3', '#f4efe1'],
  ['#2f5e1c', '#5a9e3a', '#9fe17a'],
];

/** What marks each world's planet, indexed by `world - 1`. */
export const WORLD_FEATURES: PlanetFeature[] = ['polar', 'gas', 'dense', 'ring', 'dunes', 'continents'];
