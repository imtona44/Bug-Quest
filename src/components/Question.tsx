import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { isCorrect } from '../lib/answers';
import { getSolved, markSolved } from '../lib/progress';
import { play } from '../lib/sound';
import './Question.css';

type Status = 'idle' | 'wrong' | 'solved' | 'revealed';

interface Props {
  id: string;
  room: string;
  prompt: string;
  answer: string | string[];
  hint?: string;
}

export default function Question({ id, room, prompt, answer, hint }: Props) {
  const inputId = useId();
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [showHint, setShowHint] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const feedbackRef = useRef<HTMLParagraphElement>(null);
  const userAction = useRef(false);
  const shown = Array.isArray(answer) ? answer[0] : answer;
  const locked = status === 'solved' || status === 'revealed';

  useEffect(() => {
    if (getSolved(room).includes(id)) {
      setStatus('solved');
      setValue(shown);
    }
  }, [room, id, shown]);

  useEffect(() => {
    if ((status === 'solved' || status === 'revealed') && userAction.current) {
      userAction.current = false;
      feedbackRef.current?.focus();
    }
  }, [status]);

  function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isCorrect(value, answer)) {
      markSolved(room, id);
      play('correct');
      userAction.current = true;
      setStatus('solved');
    } else {
      setStatus('wrong');
      play('wrong');
      setAttempt((n) => n + 1);
    }
  }

  return (
    <form className={`question on-console is-${status}`} onSubmit={submit} data-question={id}>
      <label htmlFor={inputId} className="question-prompt">
        {prompt}
      </label>
      <div className="question-row">
        <input
          id={inputId}
          type="text"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (status === 'wrong') setStatus('idle');
          }}
          disabled={locked}
          autoComplete="off"
          spellCheck={false}
          placeholder="Your answer"
        />
        <button type="submit" disabled={locked || value.trim() === ''}>
          Enter
        </button>
      </div>
      <div aria-live="polite">
        {status === 'solved' && (
          <p ref={feedbackRef} tabIndex={-1} className="question-feedback ok">
            Correct ✓ +100 XP
          </p>
        )}
        {status === 'wrong' && (
          <p key={attempt} className="question-feedback bad">
            ✗ Not quite — try again.
          </p>
        )}
        {status === 'revealed' && (
          <p ref={feedbackRef} tabIndex={-1} className="question-feedback">
            Answer: <code>{shown}</code>
          </p>
        )}
        {showHint && hint && !locked && <p className="question-hint">Hint: {hint}</p>}
      </div>
      {!locked && (
        <div className="question-tools">
          {hint && (
            <button type="button" className="link-button" aria-disabled={showHint} onClick={() => !showHint && setShowHint(true)}>
              Hint
            </button>
          )}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              userAction.current = true;
              setStatus('revealed');
            }}
          >
            Reveal answer
          </button>
        </div>
      )}
    </form>
  );
}
