import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { getProgress, getSolved, markSolved } from '../lib/progress';
import { getBest, markCleared, recordRun } from '../lib/best';
import {
  advance,
  battleStars,
  choose,
  current,
  endSwap,
  retakeIds,
  startBattle,
  useFifty as fiftyItem,
  useHeal as healItem,
  useSwap as swapItem,
  type Battle,
} from '../lib/battle';
import { getItems, spendItem, subscribeItems, type ItemKind, type Items } from '../lib/items';
import { HEARTS } from '../lib/run';
import type { OptionIndex, Question } from '../lib/questions';
import type { Stars } from '../lib/score';
import { play } from '../lib/sound';
import type { BossInfo } from '../lib/sprites';
import RunDialog from './RunDialog';
import './BossFight.css';

interface Props {
  room: string;
  /** The room's track id, for the arena's colours. */
  world: string;
  bank: Question[];
  /** Sprites are drawn on the server (they are SVG strings). */
  heroSvg: string;
  bossSvg: string;
  bossBlinkSvg: string;
  boss: BossInfo;
  /** The next level's chapter room, or the map after the last level. */
  next: { href: string; label: string };
  chapterHref: string;
  mapHref: string;
  /** url('/fx/level-clear-sparkle.png'), so it follows the site's base path. */
  sparkleSrc: string;
}

/** Hero attack, then boss hurt, then the next question. */
const HERO_ATTACK_MS = 450;
const HURT_MS = 400;
const RIBBON_MS = 900;
const STRIKE_MS = 450;
const HERO_DEFEAT_MS = 500;
const BOSS_DEFEAT_MS = 900;
const SWAP_MS = 1500;
const RIGHT_MARK_MS = 400;
const KEYS = ['A', 'B', 'C', 'D'] as const;
const ITEM_LABEL: Record<ItemKind, string> = { fifty: '50/50', swap: 'SWAP', heal: 'HEAL' };
const ITEM_NAME: Record<ItemKind, string> = { fifty: '50/50', swap: 'Swap', heal: 'Heal' };
const NO_FX = {
  heroAtk: false,
  bossAtk: false,
  heroHurt: false,
  bossHurt: false,
  slash: false,
  bossDead: false,
  heroDead: false,
  blink: false,
};
type Fx = typeof NO_FX;

const hearts = (n: number) => `${n} ${n === 1 ? 'heart' : 'hearts'}`;
const right = (q: Question) => q.options[q.correct];

export default function BossFight({
  room,
  world,
  bank,
  heroSvg,
  bossSvg,
  bossBlinkSvg,
  boss,
  next: nextLevel,
  chapterHref,
  mapHref,
  sparkleSrc,
}: Props) {
  // Drawn on the client only (random), so the server renders a loading line.
  const [b, setB] = useState<Battle | null>(null);
  // The latest state, for timers that fire after a render.
  const bRef = useRef<Battle | null>(null);
  const [fx, setFx] = useState<Fx>(NO_FX);
  const [picked, setPicked] = useState<OptionIndex | null>(null);
  // The boss's opening line shows until the player first acts.
  const [fought, setFought] = useState(false);
  const [showEnd, setShowEnd] = useState(false);
  // The heart that was just lost is jolting; a healed heart flashes green.
  const [losing, setLosing] = useState(false);
  const [healing, setHealing] = useState(false);
  const shownHearts = useRef(HEARTS);
  const [say, setSay] = useState('');
  const [ribbon, setRibbon] = useState<string | null>(null);
  const [items, setItems] = useState<Items>({ fifty: 0, swap: 0, heal: 0 });
  const timers = useRef<number[]>([]);
  const skippedIds = useRef<string[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const reduce = useRef(false);
  // Only move focus after the player has acted (never on page load).
  const interacted = useRef(false);

  const commit = (s: Battle) => {
    bRef.current = s;
    setB(s);
  };
  const patch = (p: Partial<Fx>) => setFx((f) => ({ ...f, ...p }));
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current = timers.current.filter((t) => t !== id);
      fn();
    }, ms);
    timers.current.push(id);
  };
  // Clear first, then set on the next tick, so the same message twice in a row is read out twice.
  const announce = (text: string) => {
    setSay('');
    later(() => setSay(text), 30);
  };
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  // The boss blinks for 130 ms every 2.6-4 s. No blink under reduced motion.
  const startBlink = () => {
    if (reduce.current) return;
    const loop = () =>
      later(() => {
        patch({ blink: true });
        later(() => {
          patch({ blink: false });
          loop();
        }, 130);
      }, 2600 + Math.random() * 1400);
    loop();
  };

  useEffect(() => {
    reduce.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    commit(startBattle(bank));
    startBlink();
    return clearTimers;
    // Once per bank.
  }, [bank]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setItems(getItems());
    return subscribeItems(() => setItems(getItems()));
  }, []);

  // A new question (or a swap that ended): focus the first answer once the player is playing.
  useEffect(() => {
    if (!b || b.phase !== 'asking' || !interacted.current) return;
    boxRef.current?.querySelector<HTMLElement>('.option:not(.is-removed)')?.focus();
    // Only when the question itself changes or asking resumes.
  }, [b?.questions, b?.index, b?.phase === 'asking']); // eslint-disable-line react-hooks/exhaustive-deps

  // A heart was just lost: jolt it once (not under reduced motion, read now in case the setting changed mid-fight).
  useEffect(() => {
    if (!b) return;
    if (b.hearts < shownHearts.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) setLosing(true);
    shownHearts.current = b.hearts;
  }, [b?.hearts]); // eslint-disable-line react-hooks/exhaustive-deps

  // After a wrong answer, NEXT takes focus.
  useEffect(() => {
    if (b?.phase === 'revealed') nextRef.current?.focus();
    // The question box is gone on a clear: park focus on the battle until the dialog opens and takes it.
    if (b?.phase === 'clear') rootRef.current?.focus({ preventScroll: true });
  }, [b?.phase]);

  if (!b) {
    return (
      <div className="battle on-console" data-testid="boss">
        <p className="boss-loading pixel">LOADING THE BOSS…</p>
      </div>
    );
  }

  const total = b.questions.length;
  const ended = b.phase === 'clear' || b.phase === 'over';
  const q = current(b);
  // A cleared fight always ends with the boss at 0, even if some questions were missed.
  const hp = b.phase === 'clear' ? 0 : total - b.right;
  const shownQ = Math.min(b.index + 1, total);
  const bossName = boss.name.toUpperCase();
  const answered = b.phase === 'correct' || b.phase === 'revealed' || b.phase === 'over';

  /** The fight is won or lost: bank the result, then open the dialog. */
  function settle(s: Battle) {
    if (s.phase !== 'clear') return;
    recordRun(room, battleStars(s), getProgress());
    markCleared(room);
    patch({ bossDead: true });
    if (reduce.current) {
      play('win');
      setShowEnd(true);
      return;
    }
    // The fanfare follows the boss's defeat.
    later(() => {
      play('win');
      setShowEnd(true);
    }, BOSS_DEFEAT_MS);
  }

  function nextQuestion() {
    const s = bRef.current;
    if (!s) return;
    const n = advance(s);
    if (n === s) return;
    setPicked(null);
    commit(n);
    settle(n);
  }

  function pick(slot: number) {
    interacted.current = true;
    const s = bRef.current;
    if (!s) return;
    if (s.phase === 'swapping') return announce('Wait for the new question');
    const option = s.order[slot];
    const asked = current(s);
    const { state, outcome } = choose(s, option, getSolved(room).includes(asked.id));
    if (outcome === 'ignored') return;
    setFought(true);
    setPicked(option);
    commit(state);
    if (outcome === 'right') {
      markSolved(room, asked.id);
      play('slash');
      announce(
        s.index === total - 1
          ? `Correct. You defeated the ${boss.name}!`
          : `Correct. You slashed the ${boss.name}. ${total - state.right} HP left.`,
      );
      if (reduce.current) {
        // No motion: the right answer stays marked for a moment before the next question.
        later(nextQuestion, RIGHT_MARK_MS);
        return;
      }
      // No XP gained means this question was already solved on an earlier run.
      setRibbon(state.xp === s.xp ? 'CORRECT!' : 'CORRECT! +100 XP');
      patch({ heroAtk: true });
      later(() => patch({ heroAtk: false, slash: true, bossHurt: true }), HERO_ATTACK_MS);
      later(() => patch({ slash: false, bossHurt: false }), HERO_ATTACK_MS + HURT_MS);
      later(() => {
        setRibbon(null);
        nextQuestion();
      }, RIBBON_MS);
      return;
    }
    // Wrong: the boss strikes.
    play('strike');
    const over = state.phase === 'over';
    announce(
      over
        ? `Game over. The answer was ${right(asked)}.`
        : `Wrong. The ${boss.name} hit you. ${hearts(state.hearts)} left. The answer was ${right(asked)}.`,
    );
    if (reduce.current) {
      if (over) {
        patch({ heroDead: true });
        play('lose');
        setShowEnd(true);
      }
      return;
    }
    patch({ bossAtk: true });
    later(() => patch({ heroHurt: true }), 200);
    later(() => {
      patch({ bossAtk: false });
      if (over) patch({ heroHurt: false, heroDead: true });
    }, STRIKE_MS);
    if (over) {
      // The sad tune follows the hero's fall.
      later(() => {
        play('lose');
        setShowEnd(true);
      }, STRIKE_MS + HERO_DEFEAT_MS);
    } else later(() => patch({ heroHurt: false }), STRIKE_MS + 150);
  }

  function tryItem(kind: ItemKind) {
    interacted.current = true;
    const s = bRef.current;
    if (!s) return;
    setFought(true);
    if (s.phase !== 'asking') return announce('Not now');
    if (s.itemUsed) return announce('One item per question');
    // Fresh storage, not the React copy: another tab may have spent the item.
    if (getItems()[kind] <= 0) return announce(`No ${ITEM_NAME[kind]} left`);
    const n = kind === 'fifty' ? fiftyItem(s) : kind === 'swap' ? swapItem(s) : healItem(s);
    if (n === s) {
      announce(kind === 'heal' ? 'Hearts are full' : kind === 'swap' ? 'No questions left to swap' : 'Not now');
      return;
    }
    if (!spendItem(kind)) return announce(`No ${ITEM_NAME[kind]} left`);
    if (kind === 'fifty') {
      commit(n);
      announce('Used 50/50: two wrong answers removed.');
    } else if (kind === 'heal') {
      commit(n);
      announce(`Healed. ${hearts(n.hearts)} left.`);
      if (!reduce.current) setHealing(true);
    } else {
      const old = n.skipped!;
      skippedIds.current.push(old.id);
      announce(`Swapped. The skipped answer was ${right(old)}.`);
      // The skipped answer shows for SWAP_MS in both motion modes: it is information, not motion.
      commit(n);
      later(() => {
        const cur = bRef.current;
        if (cur) commit(endSwap(cur));
      }, SWAP_MS);
    }
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat || e.key.length !== 1) return;
    const k = e.key.toLowerCase();
    const slot = '1234'.includes(k) ? Number(k) - 1 : 'abcd'.indexOf(k);
    if (slot < 0 || slot > 3) return;
    e.preventDefault();
    pick(slot);
  }

  function retake() {
    interacted.current = true;
    const s = bRef.current;
    if (!s) return;
    // Everything shown this fight counts as seen: the questions drawn, plus any a Swap skipped.
    const last = retakeIds(s, skippedIds.current);
    skippedIds.current = [];
    clearTimers();
    setRibbon(null);
    setSay('');
    setPicked(null);
    setFought(false);
    setShowEnd(false);
    setLosing(false);
    setHealing(false);
    setFx(NO_FX);
    shownHearts.current = HEARTS;
    commit(startBattle(bank, last));
    startBlink();
  }

  const best: Stars = ended ? (getBest(getProgress())[room] ?? 0) : 0;
  const stars = battleStars(b);
  const lostAnswer = b.phase === 'over' ? right(q) : undefined;
  const swapping = b.phase === 'swapping' && b.skipped;

  return (
    <div className="battle on-console" data-testid="boss" data-world={world} ref={rootRef} tabIndex={-1}>
      <div className="arena" aria-hidden="true">
        <div
          className={`fighter fighter--boss${fx.bossAtk ? ' is-attacking' : ''}${fx.bossHurt ? ' is-hurt' : ''}${fx.bossDead ? ' is-defeated' : ''}${fx.blink ? ' is-blinking' : ''}`}
        >
          <div className="sprite" dangerouslySetInnerHTML={{ __html: bossSvg }} />
          <div className="sprite sprite--blink" dangerouslySetInnerHTML={{ __html: bossBlinkSvg }} />
        </div>
        <div className={`slash-fx${fx.slash ? ' is-on' : ''}`} />
        {ribbon && <div className="boss-ribbon pixel">{ribbon}</div>}
        <div
          className={`fighter fighter--hero${fx.heroAtk ? ' is-attacking' : ''}${fx.heroHurt ? ' is-hurt' : ''}${fx.heroDead ? ' is-defeated' : ''}`}
        >
          <div className="sprite" dangerouslySetInnerHTML={{ __html: heroSvg }} />
        </div>
      </div>

      <div className="battle-hud pixel">
        <span className="boss-name">{bossName}</span>
        <span className="boss-hp" data-hp={hp} aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={`hp-seg${i < hp ? '' : ' is-empty'}`} />
          ))}
        </span>
        <span className={`boss-hearts${healing ? ' is-healing' : ''}`} aria-hidden="true" onAnimationEnd={(e) => e.animationName === 'heal-flash' && setHealing(false)}>
          {Array.from({ length: HEARTS }, (_, i) =>
            i < b.hearts ? (
              <span key={i} className="heart">
                ♥
              </span>
            ) : (
              <span
                key={i}
                className={`heart is-lost${i === b.hearts && losing ? ' is-losing' : ''}`}
                onAnimationEnd={i === b.hearts ? () => setLosing(false) : undefined}
              >
                ♡
              </span>
            ),
          )}
        </span>
        <span aria-hidden="true">
          Q {shownQ}/{total}
        </span>
        <span>+{b.xp} XP this run</span>
        <span className="sr-only">
          Boss HP {hp} of {total}, {hearts(b.hearts)} left, question {shownQ} of {total}
        </span>
      </div>
      <p className="sr-only" aria-live="polite">
        {say}
      </p>

      {b.phase !== 'clear' && (
        <div className="dialog-box" ref={boxRef} data-question={q.id} onKeyDown={onKey}>
          <p className="boss-says">
            <b>{bossName}:</b>{' '}
            {b.index === 0 && !fought && <span className="taunt">{boss.taunt} </span>}
            <span className="prompt">{q.prompt}</span>
          </p>
          <div className="options" role="group" aria-label="Answers">
            {[0, 1, 2, 3].map((slot) => {
              const option = b.order[slot];
              const removed = b.removed.includes(option);
              const isRight = answered && option === q.correct;
              const isWrong = (b.phase === 'revealed' || b.phase === 'over') && picked === option;
              const locked = b.phase === 'swapping';
              return (
                <button
                  key={slot}
                  type="button"
                  className={`option${isRight ? ' is-right' : ''}${isWrong ? ' is-wrong' : ''}${removed ? ' is-removed' : ''}${locked ? ' is-locked' : ''}`}
                  data-slot={slot}
                  aria-label={`${KEYS[slot]}: ${q.options[option]}${removed ? ', removed' : ''}`}
                  aria-disabled={removed || locked ? 'true' : undefined}
                  onClick={() => pick(slot)}
                >
                  <span className="key">{KEYS[slot]}</span> {q.options[option]}
                </button>
              );
            })}
          </div>
          {swapping && b.skipped && (
            <p className="skipped">
              Skipped: {b.skipped.prompt} — answer: {right(b.skipped)}
            </p>
          )}
          {(b.phase === 'revealed' || b.phase === 'over') && (
            <p className="explain" data-testid="explain">
              {q.explain}
            </p>
          )}
          {b.phase === 'revealed' && (
            <button ref={nextRef} type="button" className="btn next-btn" onClick={nextQuestion}>
              ▶ NEXT
            </button>
          )}
          <div className="items" role="group" aria-label="Items">
            {(['fifty', 'swap', 'heal'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className={`item${items[kind] <= 0 ? ' is-empty' : ''}`}
                data-item={kind}
                aria-label={`${ITEM_NAME[kind]}, ${items[kind]} left`}
                onClick={() => tryItem(kind)}
              >
                {ITEM_LABEL[kind]} ×{items[kind]}
              </button>
            ))}
          </div>
        </div>
      )}

      {ended && showEnd && (
        <RunDialog
          key={b.questions.map((x) => x.id).join()}
          sparkleSrc={sparkleSrc}
          kind={b.phase === 'clear' ? 'clear' : 'over'}
          lostAnswer={lostAnswer}
          stars={stars}
          best={b.phase === 'clear' ? (Math.max(best, stars) as Stars) : best}
          xp={b.xp}
          right={b.right}
          total={total}
          next={nextLevel}
          chapterHref={chapterHref}
          mapHref={mapHref}
          onRetake={retake}
        />
      )}
    </div>
  );
}
