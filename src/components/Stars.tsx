import { useEffect, useRef, useState } from 'react';
import { getProgress, subscribe } from '../lib/progress';
import { getBest, getCleared } from '../lib/best';
import { continueLevel, levelStars, starTotals, type LevelRef, type Stars as StarCount } from '../lib/score';
import './Stars.css';

interface Props {
  /** With `id`: all levels (needed to know which one is "continue"). Without: the levels to total up. */
  levels: LevelRef[];
  /** Show this one level's 0–3 stars. Leave out to show the star total for `levels`. */
  id?: string;
}

export default function Stars({ levels, id }: Props) {
  const [stars, setStars] = useState<StarCount>(0);
  const [isNext, setIsNext] = useState(false);
  const [total, setTotal] = useState(() => starTotals({}, levels));
  // Stars at index >= popFrom (and < stars) were earned while this page was open, so they pop.
  const [popFrom, setPopFrom] = useState<number | null>(null);
  const seen = useRef<number | null>(null);

  useEffect(() => {
    const update = () => {
      const p = getProgress();
      const best = getBest(p);
      if (id) {
        const now = levelStars(best, { id });
        if (seen.current !== null && now > seen.current) setPopFrom(seen.current);
        seen.current = now;
        setStars(now);
        setIsNext(continueLevel(levels, best, getCleared())?.id === id);
      } else {
        setTotal(starTotals(best, levels));
      }
    };
    update();
    return subscribe(update);
  }, [levels, id]);

  if (!id) {
    return (
      <span className="stars stars-total">
        <span className="star-on star-glow" aria-hidden="true">
          ★
        </span>{' '}
        {total.got}/{total.max}
        <span className="sr-only"> stars</span>
      </span>
    );
  }

  return (
    <span className="stars" data-stars={stars} data-next={isNext ? '' : undefined}>
      <span className="stars-glyphs" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={
              i < stars ? `star-on star-glow${popFrom !== null && i >= popFrom ? ' is-new' : ''}` : 'star-off'
            }
          >
            {i < stars ? '★' : '☆'}
          </span>
        ))}
      </span>
      <span className="sr-only">{stars} of 3 stars</span>
    </span>
  );
}
