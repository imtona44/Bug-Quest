import { useEffect, useRef, useState } from 'react';
import type { Stars } from '../lib/score';

export interface RunSummaryProps {
  kind: 'clear' | 'over';
  /** Stars this run earned (clear only). */
  stars: Stars;
  /** Best stars ever for this level. */
  best: Stars;
  xp: number;
  right: number;
  total: number;
  next: { href: string; label: string };
  chapterHref: string;
  mapHref: string;
  onRetake: () => void;
  /** Lets a dialog point aria-labelledby at the heading. */
  headingId?: string;
  /** The right answer to the question the run was lost on (over only). */
  lostAnswer?: string;
}

function StarRow({ count }: { count: number }) {
  return (
    <span aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? 'star-on star-glow' : 'star-off'}>
          {i < count ? '★' : '☆'}
        </span>
      ))}
    </span>
  );
}

export default function RunSummary(p: RunSummaryProps) {
  const clear = p.kind === 'clear';
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const retake = () => {
    if (spinning) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return p.onRetake();
    setSpinning(true);
    timer.current = window.setTimeout(p.onRetake, 250);
  };
  // The last level's "next" is the map already, so don't show a second MAP button.
  const showMap = clear && p.next.href !== p.mapHref;
  return (
    <div className={`run-summary is-${p.kind}`}>
      <h2 id={p.headingId} className="run-title">
        {clear ? 'LEVEL CLEAR!' : 'GAME OVER'}
      </h2>
      {clear ? (
        <p className="run-stars">
          <StarRow count={p.stars} />
          <span className="sr-only">{p.stars} of 3 stars</span>
        </p>
      ) : (
        <p className="run-line">
          You answered {p.right} of {p.total} · <span className="run-best">best <StarRow count={p.best} /></span>
          <span className="sr-only">{p.best} of 3 stars</span>
        </p>
      )}
      {!clear && p.lostAnswer && (
        <p className="run-answer">
          The answer was: <code>{p.lostAnswer}</code>
        </p>
      )}
      {clear && <p className="run-xp pixel">+{p.xp} XP this run</p>}
      <div className="run-actions">
        {clear && (
          <a className="btn run-primary" href={p.next.href}>
            {p.next.label}
          </a>
        )}
        <button
          type="button"
          className={`btn run-retake${clear ? ' btn-quiet' : ' run-primary'}${spinning ? ' is-spinning' : ''}`}
          aria-label="↻ RETAKE"
          onClick={retake}
        >
          <span className="retake-arrow" aria-hidden="true">↻</span> RETAKE
        </button>
        {showMap && (
          <a className="btn btn-quiet" href={p.mapHref}>
            ◀ MAP
          </a>
        )}
        {!clear && (
          <a className="btn btn-quiet" href={p.chapterHref}>
            ◀ BACK TO CHAPTER
          </a>
        )}
      </div>
    </div>
  );
}
