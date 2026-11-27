import { useEffect, useId, useState, type FormEvent } from 'react';
import { isCorrect } from '../lib/answers';
import { getSolved, markSolved } from '../lib/progress';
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
  const shown = Array.isArray(answer) ? answer[0] : answer;
  const locked = status === 'solved' || status === 'revealed';

  useEffect(() => {
    if (getSolved(room).includes(id)) {
      setStatus('solved');
      setValue(shown);
    }
  }, [room, id, shown]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (isCorrect(value, answer)) {
      markSolved(room, id);
      setStatus('solved');
    } else {
      setStatus('wrong');
      setAttempt((n) => n + 1);
    }
  }

  return (
    <form className={`question is-${status}`} onSubmit={submit} data-question={id}>
      <label htmlFor={inputId} className="question-prompt">
        {prompt}
      </label>
      <div className="question-row">
        <input
          id={inputId}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={locked}
          autoComplete="off"
          spellCheck={false}
          placeholder="Your answer"
        />
        <button type="submit" disabled={locked || value.trim() === ''}>
          Submit
        </button>
      </div>
      <div aria-live="polite">
        {status === 'solved' && <p className="question-feedback ok">Correct ✓</p>}
        {status === 'wrong' && (
          <p key={attempt} className="question-feedback bad">
            Not quite — try again.
          </p>
        )}
        {status === 'revealed' && (
          <p className="question-feedback">
            Answer: <code>{shown}</code>
          </p>
        )}
      </div>
      {!locked && (
        <div className="question-tools">
          {hint && (
            <button type="button" className="link-button" onClick={() => setShowHint(true)} disabled={showHint}>
              Hint
            </button>
          )}
          <button type="button" className="link-button" onClick={() => setStatus('revealed')}>
            Reveal answer
          </button>
        </div>
      )}
      {showHint && hint && !locked && <p className="question-hint">Hint: {hint}</p>}
    </form>
  );
}
