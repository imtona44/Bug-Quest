import { useEffect, useState } from 'react';
import { getSolved, subscribe } from '../lib/progress';
import './ProgressBar.css';

interface Props {
  room: string;
  total: number;
}

export default function ProgressBar({ room, total }: Props) {
  const [done, setDone] = useState(0);

  useEffect(() => {
    const update = () => setDone(Math.min(getSolved(room).length, total));
    update();
    return subscribe(update);
  }, [room, total]);

  return (
    <div className="progress">
      <div
        className="progress-blocks"
        role="progressbar"
        aria-label="Level progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`progress-block${i < done ? ' is-done' : ''}`} />
        ))}
      </div>
      <span className="progress-text" data-testid="room-progress">
        {done} of {total} questions solved
      </span>
      <span className="progress-xp pixel">+100 XP each</span>
    </div>
  );
}
