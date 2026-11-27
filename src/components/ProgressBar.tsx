import { useEffect, useState } from 'react';
import { getSolved, subscribe } from '../lib/progress';
import './ProgressBar.css';

interface Props {
  room: string;
  total: number;
  compact?: boolean;
}

export default function ProgressBar({ room, total, compact = false }: Props) {
  const [done, setDone] = useState(0);

  useEffect(() => {
    const update = () => setDone(Math.min(getSolved(room).length, total));
    update();
    return subscribe(update);
  }, [room, total]);

  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  if (compact) {
    const complete = total > 0 && done === total;
    return (
      <span className={`progress-badge${complete ? ' is-done' : ''}`}>
        {complete ? 'Completed' : `${done}/${total} solved`}
      </span>
    );
  }

  return (
    <div className="progress">
      <div
        className="progress-track"
        role="progressbar"
        aria-label="Room progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="progress-text" data-testid="room-progress">
        {done} of {total} questions solved
      </span>
    </div>
  );
}
