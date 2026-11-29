import { useEffect, useRef, useState } from 'react';
import { getSolved, subscribe } from '../lib/progress';
import { play } from '../lib/sound';
import { XP_PER_ANSWER } from '../lib/score';
import './LevelClear.css';

interface Props {
  room: string;
  total: number;
  /** The next level, or the map after the last level. */
  nextHref: string;
  nextLabel: string;
  /** url('/fx/level-clear-sparkle.png'), so it follows the site's base path. */
  sparkleSrc: string;
}

export default function LevelClear({ room, total, nextHref, nextLabel, sparkleSrc }: Props) {
  const [cleared, setCleared] = useState(false);
  const [fresh, setFresh] = useState(false);
  const was = useRef<boolean | null>(null);

  useEffect(() => {
    const update = () => {
      const now = total > 0 && Math.min(getSolved(room).length, total) === total;
      // Animate only when the level becomes clear while this page is open.
      if (was.current === false && now) {
        setFresh(true);
        if (document.visibilityState === 'visible') play('clear'); // not when another tab cleared it
      }
      was.current = now;
      setCleared(now);
    };
    update();
    return subscribe(update);
  }, [room, total]);

  const xp = total * XP_PER_ANSWER;

  return (
    <div className="level-clear-wrap">
      <p className="sr-only" aria-live="polite">
        {fresh ? `Level clear! You earned ${xp} XP.` : ''}
      </p>
      {cleared && (
        <section
          className={`level-clear on-console${fresh ? ' is-fresh' : ''}`}
          aria-labelledby="level-clear-title"
          data-testid="level-clear"
        >
          <h2 id="level-clear-title">LEVEL CLEAR!</h2>
          <div className="level-clear-stars">
            {fresh && (
              <span className="level-clear-sparkle" aria-hidden="true" style={{ backgroundImage: `url(${sparkleSrc})` }} />
            )}
            <span className="level-clear-glyphs" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="level-clear-star star-glow" style={{ animationDelay: `${i * 150}ms` }}>
                  ★
                </span>
              ))}
            </span>
            <span className="sr-only">3 of 3 stars</span>
          </div>
          <p className="level-clear-xp">+{xp} XP</p>
          <a className="btn" href={nextHref}>
            {nextLabel}
          </a>
        </section>
      )}
    </div>
  );
}
