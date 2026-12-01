import { useEffect, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { getBest, getCleared } from '../lib/best';
import { continueLevel, levelStars, solvedIn, type LevelRef } from '../lib/score';

interface Props {
  levels: (LevelRef & { n: number; href: string })[];
}

export default function ContinueButton({ levels }: Props) {
  const first = levels[0];
  const [target, setTarget] = useState({ label: '▶ START', href: first.href });

  useEffect(() => {
    const update = () => {
      const p = getProgress();
      const best = getBest(p);
      const cleared = getCleared();
      const started = cleared.length > 0 || levels.some((l) => solvedIn(p, l) > 0 || levelStars(best, l) > 0);
      const next = continueLevel(levels, best, cleared);
      if (!started) setTarget({ label: '▶ START', href: first.href });
      else if (next) setTarget({ label: `▶ CONTINUE: LEVEL ${next.n}`, href: next.href });
      else setTarget({ label: '▶ PLAY AGAIN', href: first.href });
    };
    update();
    return subscribe(update);
  }, [levels, first]);

  return (
    <a className="btn continue-btn" href={target.href} data-testid="continue">
      {target.label}
    </a>
  );
}
