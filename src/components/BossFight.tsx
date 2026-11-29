import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { getProgress, getSolved, markSolved } from '../lib/progress';
import { getBest, recordRun } from '../lib/best';
import { HEARTS, answer, next, reveal, runStars, startRun, type BankQuestion, type RunState } from '../lib/run';
import type { Stars } from '../lib/score';
import { play } from '../lib/sound';
import RunDialog from './RunDialog';
import './BossFight.css';

interface Props {
  room: string;
  bank: BankQuestion[];
  /** The next level's chapter room, or the map after the last level. */
  next: { href: string; label: string };
  chapterHref: string;
  mapHref: string;
  /** url('/fx/level-clear-sparkle.png'), so it follows the site's base path. */
  sparkleSrc: string;
}

/** How long the "CORRECT!" ribbon shows before the next question. */
const RIBBON_MS = 900;
const hearts = (n: number) => `${n} ${n === 1 ? 'heart' : 'hearts'}`;

export default function BossFight({ room, bank, next: nextLevel, chapterHref, mapHref, sparkleSrc }: Props) {
  const inputId = useId();
  // Drawn on the client only (random), so the server renders a loading line.
  const [run, setRun] = useState<RunState | null>(null);
  const [value, setValue] = useState('');
  const [showHint, setShowHint] = useState(false);
  // True when the current question ended by a wrong answer rather than a Reveal.
  const [missed, setMissed] = useState(false);
  // The heart that was just lost is jolting.
  const [losing, setLosing] = useState(false);
  const shownHearts = useRef(HEARTS);
  const [say, setSay] = useState('');
  const [ribbon, setRibbon] = useState<string | null>(null);
  const lastIds = useRef<string[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const reduce = useRef(false);
  // Only move focus after the player has acted (never on page load).
  const interacted = useRef(false);

  useEffect(() => {
    reduce.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setRun(startRun(bank));
    return () => window.clearTimeout(timer.current);
  }, [bank]);

  // Reset the answer box where the question advances, so the new question never flashes the old answer.
  const resetBox = () => {
    setValue('');
    setShowHint(false);
    setMissed(false);
  };
  const advance = (s: RunState) => {
    resetBox();
    return next(s);
  };

  // A new question: clear the box and hint; focus the input once the player is playing.
  useEffect(() => {
    if (!run || run.phase !== 'asking') return;
    setValue('');
    setShowHint(false);
    setMissed(false);
    if (interacted.current) inputRef.current?.focus();
    // Only when the question itself changes.
  }, [run?.questions, run?.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // A heart was just lost: jolt it once (not under reduced motion).
  useEffect(() => {
    if (!run) return;
    if (run.hearts < shownHearts.current && !reduce.current) setLosing(true);
    shownHearts.current = run.hearts;
  }, [run?.hearts]); // eslint-disable-line react-hooks/exhaustive-deps

  // End of a run: save the result and play its sound.
  useEffect(() => {
    if (!run) return;
    if (run.phase === 'clear') {
      recordRun(room, runStars(run), getProgress());
      play('clear');
    }
    if (run.phase === 'over') play('gameover');
    if (run.phase === 'revealed') nextRef.current?.focus();
  }, [run?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!run) {
    return (
      <div className="boss on-console" data-testid="boss">
        <p className="boss-loading pixel">LOADING THE BOSS…</p>
      </div>
    );
  }

  const total = run.questions.length;
  const ended = run.phase === 'clear' || run.phase === 'over';
  const q = run.questions[Math.min(run.index, total - 1)];
  const shownAnswer = Array.isArray(q.answer) ? q.answer[0] : q.answer;

  function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    interacted.current = true;
    if (!run) return;
    const current = run.questions[run.index];
    const already = getSolved(room).includes(current.id);
    // The run decides, not the DOM: a re-enabled input after a reveal is ignored here.
    const { state, outcome } = answer(run, value, already);
    if (outcome === 'ignored') return;
    if (outcome === 'wrong') {
      const right = Array.isArray(current.answer) ? current.answer[0] : current.answer;
      setRun(state);
      setMissed(true);
      play('wrong');
      setSay(
        state.phase === 'over'
          ? `Game over. The answer was ${right}.`
          : `Wrong. The answer is ${right}. ${hearts(state.hearts)} left.`,
      );
      return;
    }
    markSolved(room, current.id);
    play('correct');
    const after = state.index + 1;
    setSay(after >= state.questions.length ? 'Correct. Level clear!' : `Correct. Question ${after + 1} of ${state.questions.length}.`);
    if (reduce.current) {
      setRun(advance(state));
      return;
    }
    setRun(state);
    setRibbon(already ? 'CORRECT!' : 'CORRECT! +100 XP');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setRibbon(null);
      resetBox();
      setRun((s) => (s ? next(s) : s));
    }, RIBBON_MS);
  }

  function giveUp() {
    interacted.current = true;
    if (!run) return;
    const state = reveal(run);
    if (state === run) return;
    setRun(state);
    setMissed(false);
    const revealed = Array.isArray(run.questions[run.index].answer)
      ? run.questions[run.index].answer[0]
      : (run.questions[run.index].answer as string);
    setSay(state.phase === 'over' ? `Game over. The answer was ${revealed}.` : `Answer revealed. ${hearts(state.hearts)} left.`);
  }

  function retake() {
    interacted.current = true;
    if (!run) return;
    lastIds.current = run.questions.map((x) => x.id);
    window.clearTimeout(timer.current);
    setRibbon(null);
    setSay('');
    setMissed(false);
    setLosing(false);
    shownHearts.current = HEARTS;
    setRun(startRun(bank, lastIds.current));
  }

  const formClass = `is-${run.phase}${missed ? ' is-missed' : ''}`;
  const best: Stars = ended ? (getBest(getProgress())[room] ?? 0) : 0;

  return (
    <div className="boss on-console" data-testid="boss">
      <p className="boss-status pixel">
        <span className="boss-hearts" aria-hidden="true">
          {Array.from({ length: HEARTS }, (_, i) =>
            i < run.hearts ? (
              <span key={i} className="heart">
                ♥
              </span>
            ) : (
              <span
                key={i}
                className={`heart is-lost${i === run.hearts && losing ? ' is-losing' : ''}`}
                onAnimationEnd={i === run.hearts ? () => setLosing(false) : undefined}
                // React has no onAnimationCancel prop, so listen natively (a cancelled jolt must not stick).
                ref={
                  i === run.hearts
                    ? (el) => el?.addEventListener('animationcancel', () => setLosing(false), { once: true })
                    : undefined
                }
              >
                ♡
              </span>
            ),
          )}
        </span>
        <span className="sr-only">{hearts(run.hearts)} left, </span>
        <span aria-hidden="true">Q {Math.min(run.index + 1, total)}/{total}</span>
        <span className="sr-only">question {Math.min(run.index + 1, total)} of {total}, </span>
        <span>+{run.xp} XP this run</span>
      </p>
      <p className="sr-only" aria-live="polite">
        {say}
      </p>

      {run.phase !== 'clear' && (
        <form key={q.id} className={`question ${formClass}`} onSubmit={submit} data-question={q.id}>
          <label htmlFor={inputId} className="question-prompt">
            {q.prompt}
          </label>
          <div className="question-row">
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={run.phase !== 'asking'}
              autoComplete="off"
              spellCheck={false}
              placeholder="Your answer"
            />
            <button type="submit" disabled={run.phase !== 'asking' || value.trim() === ''}>
              Enter
            </button>
          </div>
          <div>
            {(run.phase === 'revealed' || run.phase === 'over') && (
              <p className={`question-feedback${missed ? ' bad' : ''}`}>
                {missed && <>✗ Not quite. </>}Answer: <code>{shownAnswer}</code>
              </p>
            )}
            {showHint && run.phase === 'asking' && <p className="question-hint">Hint: {q.hint}</p>}
          </div>
          {run.phase === 'asking' && (
            <div className="question-tools">
              <button
                type="button"
                className="link-button"
                aria-disabled={showHint}
                onClick={() => !showHint && setShowHint(true)}
              >
                Hint
              </button>
              <button type="button" className="link-button" onClick={giveUp}>
                Reveal answer (costs <span aria-hidden="true">♥</span>
                <span className="sr-only">a heart</span>)
              </button>
            </div>
          )}
          {run.phase === 'revealed' && (
            <button ref={nextRef} type="button" className="btn boss-next" onClick={() => setRun(advance(run))}>
              ▶ NEXT
            </button>
          )}
        </form>
      )}

      {ended && (
        <RunDialog
          key={run.questions.map((x) => x.id).join()}
          sparkleSrc={sparkleSrc}
          kind={run.phase === 'clear' ? 'clear' : 'over'}
          lostAnswer={run.phase === 'over' ? shownAnswer : undefined}
          stars={runStars(run)}
          best={run.phase === 'clear' ? (Math.max(best, runStars(run)) as Stars) : best}
          xp={run.xp}
          right={run.right}
          total={total}
          next={nextLevel}
          chapterHref={chapterHref}
          mapHref={mapHref}
          onRetake={retake}
        />
      )}

      {ribbon &&
        createPortal(
          <div className="boss-ribbon pixel" aria-hidden="true">
            {ribbon}
          </div>,
          document.body,
        )}
    </div>
  );
}
