export const TRACKS = [
  { id: 'basics', label: 'Start here', blurb: 'How the web works, in plain words.' },
  { id: 'client-side', label: 'Client-side tricks', blurb: "Bugs that fool the victim's browser." },
  { id: 'injection', label: 'Injection', blurb: 'Bugs where your text turns into code.' },
  { id: 'server-side', label: 'Server-side', blurb: 'Bugs that make the server do the attacker’s errands.' },
  { id: 'logic', label: 'Logic & access', blurb: 'Bugs in the rules, not the code.' },
  { id: 'method', label: "The hunter's method", blurb: 'Finding bugs and reporting them well.' },
] as const;

export type TrackId = (typeof TRACKS)[number]['id'];
export const TRACK_IDS = TRACKS.map((t) => t.id) as [TrackId, ...TrackId[]];
