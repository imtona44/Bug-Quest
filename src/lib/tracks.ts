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
