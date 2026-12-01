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

export function bossSvg(track: TrackId, size: number, opts?: { blink?: boolean }): string {
  const d = BOSS_DESIGNS[track];
  return toSvg(make(48, d.parts, d.stamps, opts?.blink ? { blink: true, lid: d.lid } : undefined), 48, size);
}
