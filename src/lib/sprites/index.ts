import type { TrackId } from '../tracks';
import { make, toSvg } from './engine';
import { HERO } from './hero';
import { BOSS_DESIGNS } from './bosses';

export interface BossInfo {
  track: TrackId;
  name: string;
  taunt: string;
}

export const BOSS_INFO: Record<TrackId, BossInfo> = {
  basics: { track: 'basics', name: 'Frost Golem', taunt: 'FROST GOLEM blocks the way!' },
  'client-side': { track: 'client-side', name: 'Crumb Wraith', taunt: 'CRUMB WRAITH wants your cookies!' },
  injection: { track: 'injection', name: 'Venom Cobra', taunt: 'VENOM COBRA rears up to strike!' },
  'server-side': { track: 'server-side', name: 'Daemon Crab', taunt: 'DAEMON CRAB powers up its claws!' },
  logic: { track: 'logic', name: 'Lock Knight', taunt: 'LOCK KNIGHT bars the door!' },
  method: { track: 'method', name: 'Recon Eye', taunt: 'RECON EYE has spotted you!' },
};

export function heroSvg(size: number): string {
  return toSvg(make(32, HERO.parts, HERO.stamps), 32, size);
}

/** The boss drawn at `size`. With `blink`, only the pixels that differ from the open-eyed sprite: a layer to stack on top of it. */
export function bossSvg(track: TrackId, size: number, opts?: { blink?: boolean }): string {
  const d = BOSS_DESIGNS[track];
  const open = make(48, d.parts, d.stamps);
  if (!opts?.blink) return toSvg(open, 48, size);
  const shut = make(48, d.parts, d.stamps, { blink: true, lid: d.lid });
  return toSvg(
    shut.map((c, i) => (c !== open[i] ? c : null)),
    48,
    size,
  );
}
