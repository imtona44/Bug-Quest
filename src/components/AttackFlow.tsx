import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { clampStep, validateFlow, type Actor, type FlowStep } from '../lib/flow';
import './AttackFlow.css';

const COL = 170; // width of one actor column
const TOP = 72; // first arrow row starts below the actor boxes
const ROW = 54; // vertical space per step
const LOOP = 34; // width of a self-step loop

interface Props {
  title: string;
  actors: Actor[];
  steps: FlowStep[];
}

export default function AttackFlow({ title, actors, steps }: Props) {
  validateFlow(actors, steps);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [step, setStep] = useState(0);
  const go = (n: number) => setStep(clampStep(n, steps.length));

  const x = (id: string) => actors.findIndex((a) => a.id === id) * COL + COL / 2;
  const width = Math.max(actors.length, 1) * COL;
  const height = TOP + steps.length * ROW + 16;
  const current = step > 0 ? steps[step - 1] : undefined;
  const scrollRef = useRef<HTMLDivElement>(null);

  // On narrow screens the diagram is wider than its box: keep the current arrow centred.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !current || box.scrollWidth <= box.clientWidth) return;
    const svg = box.querySelector('svg');
    if (!svg) return;
    const scale = svg.getBoundingClientRect().width / width;
    const mid = ((x(current.from) + x(current.to)) / 2) * scale;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ left: Math.max(0, mid - box.clientWidth / 2), behavior: reduce ? 'auto' : 'smooth' });
  }, [step]);

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(step + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(step - 1);
    }
  }

  return (
    <div
      className="flow"
      role="group"
      tabIndex={0}
      onKeyDown={onKey}
      aria-label={`${title}. Use the Next and Back buttons or the arrow keys to step through.`}
    >
      <div className="flow-scroll" ref={scrollRef}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} style={{ maxWidth: width, minWidth: Math.min(520, width) }}>
          <defs>
            <marker id={`${uid}-m`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path className="flow-marker" d="M0,0 L10,5 L0,10 z" />
            </marker>
            <marker id={`${uid}-c`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path className="flow-marker is-current" d="M0,0 L10,5 L0,10 z" />
            </marker>
          </defs>

          {actors.map((a, i) => (
            <g key={a.id}>
              <line className="flow-lifeline" x1={i * COL + COL / 2} y1={50} x2={i * COL + COL / 2} y2={height - 6} />
              <rect className={`flow-actor kind-${a.kind}`} x={i * COL + 10} y={8} width={COL - 20} height={42} rx={9} />
              <text className="flow-actor-label" x={i * COL + COL / 2} y={29}>
                {a.label}
              </text>
            </g>
          ))}

          {steps.slice(0, step).map((s, i) => {
            const y = TOP + i * ROW + ROW / 2;
            const isCurrent = i === step - 1;
            const marker = `url(#${uid}-${isCurrent ? 'c' : 'm'})`;
            const x1 = x(s.from);
            const x2 = x(s.to);
            const self = s.from === s.to;
            const lastColumn = self && actors.findIndex((a) => a.id === s.from) === actors.length - 1;
            const dir = x2 >= x1 ? 1 : -1;
            return (
              <g key={i} className={`flow-step${isCurrent ? ' is-current' : ''}`}>
                {self ? (
                  <path
                    className="flow-arrow"
                    pathLength={1}
                    d={
                      lastColumn
                        ? `M${x1},${y - 8} h${-LOOP} v18 h${LOOP - 6}`
                        : `M${x1},${y - 8} h${LOOP} v18 h${-LOOP + 6}`
                    }
                    markerEnd={marker}
                  />
                ) : (
                  <line
                    className="flow-arrow"
                    pathLength={1}
                    x1={x1 + dir * 4}
                    y1={y}
                    x2={x2 - dir * 6}
                    y2={y}
                    markerEnd={marker}
                  />
                )}
                <text
                  className="flow-arrow-label"
                  x={self ? (lastColumn ? x1 - LOOP - 8 : x1 + LOOP + 8) : (x1 + x2) / 2}
                  y={y - 10}
                  textAnchor={self ? (lastColumn ? 'end' : 'start') : 'middle'}
                >
                  {i + 1}. {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="flow-caption" aria-live="polite">
        {current ? (
          <>
            <strong>Step {step}:</strong> {current.caption}
          </>
        ) : steps.length === 0 ? (
          'No steps'
        ) : (
          'Press Next (or the → key) to watch the attack happen.'
        )}
      </p>
      {current?.detail && (
        <pre className="flow-detail">
          <code>{current.detail}</code>
        </pre>
      )}

      <div className="flow-controls">
        <button type="button" onClick={() => go(step - 1)} aria-disabled={step === 0}>
          ← Back
        </button>
        <span className="flow-count">
          {step} / {steps.length}
        </span>
        <button type="button" className="primary" onClick={() => go(step + 1)} aria-disabled={step === steps.length}>
          Next →
        </button>
        <button type="button" className="link-button" onClick={() => go(0)} aria-disabled={step === 0}>
          Restart
        </button>
      </div>
    </div>
  );
}
