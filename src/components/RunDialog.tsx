import { useEffect, useId, useRef, useState } from 'react';
import RunSummary, { type RunSummaryProps } from './RunSummary';
import './RunDialog.css';

interface Props extends Omit<RunSummaryProps, 'headingId'> {
  /** url('/fx/level-clear-sparkle.png'), so it follows the site's base path. */
  sparkleSrc: string;
}

/** The end-of-run result as a centred modal pop-up. After Esc, the same result stays on the page as a strip. */
export default function RunDialog({ sparkleSrc, ...summary }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const [open, setOpen] = useState(true);
  const [reduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // The sparkle plays once; remove it afterwards so it never sits over the text below it.
  const [sparkle, setSparkle] = useState(!reduce);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>('.run-primary')?.focus();
    const onClose = () => setOpen(false);
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, []);

  // After Esc the dialog is gone; hand focus to the strip's primary action instead of <body>.
  useEffect(() => {
    if (!open) stripRef.current?.querySelector<HTMLElement>('.run-primary')?.focus();
  }, [open]);

  const retake = () => {
    ref.current?.close();
    summary.onRetake();
  };

  if (!open) {
    return (
      <div ref={stripRef} data-testid="run-results">
        <RunSummary {...summary} />
      </div>
    );
  }

  return (
    <dialog ref={ref} className="run-dialog" aria-labelledby={headingId} data-testid="run-dialog">
      <div className={`run-box is-${summary.kind}`}>
        {summary.kind === 'clear' && sparkle && (
          <span
            className="run-sparkle"
            aria-hidden="true"
            style={{ backgroundImage: `url(${sparkleSrc})` }}
            onAnimationEnd={(e) => e.animationName === 'run-sparkle-y' && setSparkle(false)}
          />
        )}
        <RunSummary {...summary} headingId={headingId} onRetake={retake} />
      </div>
    </dialog>
  );
}
