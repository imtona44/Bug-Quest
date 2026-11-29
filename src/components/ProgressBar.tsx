import { useEffect, useRef, useState } from 'react';
import { getSolved, subscribe } from '../lib/progress';
import './ProgressBar.css';

interface Props {
  room: string;
  total: number;
}

export default function ProgressBar({ room, total }: Props) {
  const [done, setDone] = useState(0);
  // Blocks at index >= popFrom (and < done) filled while this page was open, so they pop.
  const [popFrom, setPopFrom] = useState<number | null>(null);
  const seen = useRef<number | null>(null);

  useEffect(() => {
    const update = () => {
      const now = Math.min(getSolved(room).length, total);
      if (seen.current !== null && now > seen.current) setPopFrom(seen.current);
      seen.current = now;
      setDone(now);
    };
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
          <span
            key={i}
            className={`progress-block${i < done ? ' is-done' : ''}${
              popFrom !== null && i >= popFrom && i < done ? ' is-new' : ''
            }`}
          />
        ))}
      </div>
      <span className="progress-text" data-testid="room-progress">
        {done} of {total} questions solved
      </span>
      <span className="progress-xp pixel">+100 XP each</span>
    </div>
  );
}
