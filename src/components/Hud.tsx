import { useEffect, useRef, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { getBest, getCleared } from '../lib/best';
import { clearedCount, xpFor, type LevelRef } from '../lib/score';
import { ROLL_MS, rollAt } from '../lib/roll';
import './Hud.css';

interface Props {
  levels: LevelRef[];
}

export default function Hud({ levels }: Props) {
  const [xp, setXp] = useState(0);
  const [shown, setShown] = useState(0);
  const [cleared, setCleared] = useState(0);
  const shownRef = useRef(0);
  const frame = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let mounted = false;
    const show = (v: number) => {
      shownRef.current = v;
      setShown(v);
    };
    const update = () => {
      const p = getProgress();
      const next = xpFor(p, levels);
      setXp(next);
      setCleared(clearedCount(getBest(p), levels, getCleared()));
      cancelAnimationFrame(frame.current);
      // First value after hydration, or reduced motion: jump straight there.
      if (!mounted || reduce) {
        show(next);
        return;
      }
      const from = shownRef.current;
      const start = performance.now();
      const tick = (now: number) => {
        const t = (now - start) / ROLL_MS;
        show(rollAt(from, next, t));
        if (t < 1) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    };
    update();
    mounted = true;
    const unsubscribe = subscribe(update);
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame.current);
    };
  }, [levels]);

  return (
    <p className="hud" data-testid="hud">
      <span className="hud-item">
        {/* The rolling digits are visual only; screen readers get the final value once. */}
        <span aria-hidden="true">
          XP <span className="hud-value">{String(shown).padStart(5, '0')}</span>
        </span>
        <span className="sr-only">{xp} XP</span>
      </span>
      <span className="hud-item">
        <span className="hud-value">
          <span className="hud-cleared">{cleared}</span>/{levels.length}
        </span>
        <span className="hud-word"> cleared</span>
      </span>
    </p>
  );
}
