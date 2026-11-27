export type ActorKind = 'attacker' | 'victim' | 'browser' | 'server' | 'internal';

export interface Actor {
  id: string;
  label: string;
  kind: ActorKind;
}

export interface FlowStep {
  from: string;
  to: string;
  label: string;
  caption: string;
  detail?: string;
}

export function clampStep(step: number, count: number): number {
  return Math.min(Math.max(step, 0), count);
}

export function validateFlow(actors: Actor[], steps: FlowStep[]): void {
  const ids = new Set(actors.map((a) => a.id));
  steps.forEach((s, i) => {
    for (const end of [s.from, s.to]) {
      if (!ids.has(end)) throw new Error(`AttackFlow: step ${i + 1} uses unknown actor "${end}"`);
    }
  });
}
