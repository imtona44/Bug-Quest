import { useEffect, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { clearedCount, xpFor, type LevelRef } from '../lib/score';
import './Hud.css';

interface Props {
  levels: LevelRef[];
}

export default function Hud({ levels }: Props) {
  const [xp, setXp] = useState(0);
  const [cleared, setCleared] = useState(0);

  useEffect(() => {
    const update = () => {
      const p = getProgress();
      setXp(xpFor(p, levels));
      setCleared(clearedCount(p, levels));
    };
    update();
    return subscribe(update);
  }, [levels]);

  return (
    <p className="hud" data-testid="hud">
      <span className="hud-item">
        XP <span className="hud-value">{String(xp).padStart(5, '0')}</span>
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
