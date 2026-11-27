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
  const ids = new Set<string>();
  for (const a of actors) {
    if (ids.has(a.id)) throw new Error(`AttackFlow: duplicate actor id "${a.id}"`);
    ids.add(a.id);
  }
  steps.forEach((s, i) => {
    if (s.label.length > 24) throw new Error(`AttackFlow: step ${i + 1} label is too long (max 24 characters)`);
    for (const end of [s.from, s.to]) {
      if (!ids.has(end)) throw new Error(`AttackFlow: step ${i + 1} uses unknown actor "${end}"`);
    }
  });
}
