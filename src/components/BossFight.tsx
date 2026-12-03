import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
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
/** The battle intro: dark halves part, the fighters and the cards slide in, then the idle motion starts. */
const INTRO_MS = 1200;
/** The boss flashes white for this long; the shards burst then and finish with BOSS_DEFEAT_MS. */
const FLASH_MS = 450;
const SHARDS = 16;
/** Contact is where the attack keyframes reach their hold (55%): the hit lands then, not when the lunge ends. */
const CONTACT = 0.55;
const HERO_CONTACT_MS = Math.round(HERO_ATTACK_MS * CONTACT);
const BOSS_CONTACT_MS = Math.round(STRIKE_MS * CONTACT);
/** The boss's line types at 45 characters per second, with a blip every 3rd character. */
const TYPE_MS = 1000 / 45;
const BLIP_EVERY = 3;
/** "Everything is shown": any count at least the text's length. */
const ALL = 1e9;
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
  shards: false,
};
type Fx = typeof NO_FX;
type Shake = '' | 'is-shaking' | 'is-shaking-hard';
/** A floating -1 over the fighter that was hit. */
interface Dmg {
  id: number;
  at: 'boss' | 'hero';
}

/** The shards' flight: a unit vector per shard (angle i x 22.5 degrees) and a reach of 0.45-0.85 boss widths, drawn once per fight. */
const shardFlight = () =>
  Array.from({ length: SHARDS }, (_, i) => {
    const a = (i * 22.5 * Math.PI) / 180;
    return { ux: Math.cos(a), uy: Math.sin(a), k: 0.45 + Math.random() * 0.4 };
  });

/** Above half is green, above a third yellow, otherwise red. */
const tone = (hp: number, max: number) => (hp / max > 0.5 ? 'good' : hp / max > 0.34 ? 'warn' : 'low');
/** The first `n` characters, then the rest transparent (still in the DOM, so the box never reflows). */
function Typed({ text, n }: { text: string; n: number }) {
  const at = Math.max(0, Math.min(n, text.length));
  return (
    <>
      {text.slice(0, at)}
      {at < text.length && <span className="untyped">{text.slice(at)}</span>}
    </>
  );
}
function HpBar({ className, hp, max, onAnimationEnd }: { className: string; hp: number; max: number; onAnimationEnd?: (name: string) => void }) {
  return (
    <span
      className={className}
      data-hp={hp}
      data-tone={tone(hp, max)}
      aria-hidden="true"
      onAnimationEnd={onAnimationEnd && ((e) => onAnimationEnd(e.animationName))}
    >
      <i className="hp-fill" style={{ width: `${(hp / max) * 100}%` }} />
    </span>
  );
}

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
  const APPEARS = `${boss.name.toUpperCase()} appears!`;
  // Drawn on the client only (random), so the server renders a loading line.
  const [b, setB] = useState<Battle | null>(null);
  // The latest state, for timers that fire after a render.
  const bRef = useRef<Battle | null>(null);
  const [fx, setFx] = useState<Fx>(NO_FX);
  // The screen's shake, and the floating -1s (each with its own id, so two in a row both show).
  const [shake, setShake] = useState<Shake>('');
  const [dmgs, setDmgs] = useState<Dmg[]>([]);
  const dmgId = useRef(0);
  const [picked, setPicked] = useState<OptionIndex | null>(null);
  // The boss's opening line shows until the player first acts.
  const [fought, setFought] = useState(false);
  const [showEnd, setShowEnd] = useState(false);
  // The hero bar jolts when a heart is lost and flashes green when one is healed.
  const [losing, setLosing] = useState(false);
  const [healing, setHealing] = useState(false);
  const shownHearts = useRef(HEARTS);
  const [say, setSay] = useState('');
  // How much of the strip's line is typed, for one question (the key says which).
  // `off` is how many characters of the "<BOSS> appears!" lead-in this line started with (0 when it did not start in the intro).
  const [typed, setTyped] = useState({ key: '', n: 0, off: 0 });
  const typeGen = useRef(0);
  const typeKey = useRef('');
  const typeLen = useRef(0);
  const typeLead = useRef(0);
  const typeOff = useRef(0);
  // The battle intro (about 1.2 s): never under reduced motion; any act skips it.
  const [intro, setIntro] = useState(false);
  const introRef = useRef(false);
  // Bumped on a retake, so the same first question still types again.
  const [round, setRound] = useState(0);
  // Where the boss's centre is (percent of the arena), for the shards.
  const [shardAt, setShardAt] = useState({ x: 70, y: 25, w: 120 });
  // One flight per fight: drawn again on a retake.
  const flight = useMemo(shardFlight, [round]);
  const bossRef = useRef<HTMLDivElement>(null);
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
  // Read live too: after a mid-fight switch to reduced motion the CSS backstop hides these, animationend never fires, and they would stick.
  const hit = (at: Dmg['at'], hard: boolean) => {
    if (reduce.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setShake(hard ? 'is-shaking-hard' : 'is-shaking');
    setDmgs((d) => [...d, { id: ++dmgId.current, at }]);
  };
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

  const endIntro = () => {
    introRef.current = false;
    setIntro(false);
  };
  const startIntro = () => {
    if (reduce.current) return;
    introRef.current = true;
    setIntro(true);
    later(endIntro, INTRO_MS);
  };
  // Show the whole line now, and skip the intro: an answer, an item, any key or a press on the screen.
  const finishTyping = () => {
    typeGen.current++;
    setTyped({ key: typeKey.current, n: ALL, off: typeOff.current });
    if (introRef.current) endIntro();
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
    startIntro();
    return clearTimers;
    // Once per bank.
  }, [bank]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new question (or a swapped one): type its line from the start. The strip's text is all in the DOM from the first frame.
  const key = b ? `${round}:${current(b).id}#${b.index}` : '';
  // The taunt leads the line on the first question, until the player acts.
  const lead = b && b.index === 0 && !fought ? boss.taunt.length + 1 : 0;
  typeKey.current = key;
  typeLen.current = b ? lead + current(b).prompt.length : 0;
  typeLead.current = lead;
  useEffect(() => {
    if (!key) return;
    const gen = ++typeGen.current;
    if (reduce.current) return;
    // The opening line types "<BOSS> appears!" first, then the taunt and the question, as one string.
    const off = introRef.current && typeLead.current > 0 ? APPEARS.length + 1 : 0;
    typeOff.current = off;
    const step = (n: number) =>
      later(() => {
        if (gen !== typeGen.current) return;
        setTyped({ key, n, off });
        if (n % BLIP_EVERY === 0) play('blip');
        if (n < off + typeLen.current) step(n + 1);
      }, TYPE_MS);
    setTyped({ key, n: 0, off });
    step(1);
    // The loop stops at the end of the text, or when the generation moves on.
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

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
    // The boss flashes white, then breaks into shards from FLASH_MS on (they fly for the rest of BOSS_DEFEAT_MS).
    later(() => {
      const el = bossRef.current;
      const arena = el?.parentElement;
      if (el && arena && arena.offsetWidth > 0) {
        setShardAt({
          x: ((el.offsetLeft + el.offsetWidth / 2) / arena.offsetWidth) * 100,
          y: ((el.offsetTop + el.offsetHeight / 2) / arena.offsetHeight) * 100,
          w: el.offsetWidth,
        });
      }
      patch({ shards: true });
    }, FLASH_MS);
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
    finishTyping();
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
      later(() => patch({ heroAtk: false }), HERO_ATTACK_MS);
      later(() => {
        patch({ slash: true, bossHurt: true });
        hit('boss', false);
      }, HERO_CONTACT_MS);
      later(() => patch({ slash: false, bossHurt: false }), HERO_CONTACT_MS + HURT_MS);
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
    later(() => {
      patch({ heroHurt: true });
      hit('hero', true);
    }, BOSS_CONTACT_MS);
    later(() => patch({ bossAtk: false }), STRIKE_MS);
    // The hurt plays in full (to BOSS_CONTACT_MS + HURT_MS) before the hero kneels.
    const hurtEnd = BOSS_CONTACT_MS + HURT_MS;
    if (over) {
      later(() => patch({ heroHurt: false, heroDead: true }), hurtEnd);
      // The sad tune follows the hero's fall.
      later(() => {
        play('lose');
        setShowEnd(true);
      }, hurtEnd + HERO_DEFEAT_MS);
    } else later(() => patch({ heroHurt: false }), hurtEnd);
  }

  function tryItem(kind: ItemKind) {
    interacted.current = true;
    finishTyping();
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
    setShake('');
    setDmgs([]);
    setRound((r) => r + 1);
    shownHearts.current = HEARTS;
    commit(startBattle(bank, last));
    startBlink();
    startIntro();
  }

  const best: Stars = ended ? (getBest(getProgress())[room] ?? 0) : 0;
  const stars = battleStars(b);
  const lostAnswer = b.phase === 'over' ? right(q) : undefined;
  const swapping = b.phase === 'swapping' && b.skipped;

  // Under reduced motion nothing types.
  const n = reduce.current ? ALL : typed.key === key ? typed.n : 0;
  // While the intro plays on the opening line, the strip leads with "<BOSS> appears!"; the typed count then includes it.
  // A line that started in the intro keeps its lead-in to the end, so the strip never jumps when the intro ends.
  const startedInIntro = !reduce.current && (typed.key === key ? typed.off > 0 : intro && lead > 0);
  const introLine = lead > 0 && startedInIntro;
  const off = startedInIntro ? APPEARS.length + 1 : 0;
  const endLine = b.phase === 'clear' ? `${bossName} fell!` : b.phase === 'over' ? 'You were defeated…' : null;

  return (
    <div className="battle on-console" data-testid="boss" data-world={world} ref={rootRef} tabIndex={-1} onKeyDown={finishTyping}>
      <div
        className={`screen${shake ? ` ${shake}` : ''}${intro ? ' is-intro' : ''}`}
        onPointerDown={finishTyping}
        onAnimationEnd={(e) => {
          // Only the screen's own shake (animations of the children bubble up here too).
          if (e.target === e.currentTarget && e.animationName.startsWith('shake-')) setShake('');
        }}
      >
        <div className="arena" aria-hidden="true">
          <div className="platform platform--boss" />
          <div className="platform platform--hero" />
          <div
            ref={bossRef}
            className={`fighter fighter--boss${fx.bossAtk ? ' is-attacking' : ''}${fx.bossHurt ? ' is-hurt' : ''}${fx.bossDead ? ' is-defeated' : ''}${fx.blink ? ' is-blinking' : ''}`}
          >
            <div className="sprite" dangerouslySetInnerHTML={{ __html: bossSvg }} />
            <div className="sprite sprite--blink" dangerouslySetInnerHTML={{ __html: bossBlinkSvg }} />
          </div>
          <div className={`slash-fx${fx.slash ? ' is-on' : ''}`} />
          {fx.shards && (
            <div
              className="shards"
              style={{ left: `${shardAt.x}%`, top: `${shardAt.y}%`, '--s': `${Math.max(8, Math.round(shardAt.w / 10))}px` } as CSSProperties}
            >
              {flight.map((f, i) => (
                <i
                  key={i}
                  style={{ '--dx': `${Math.round(f.ux * f.k * shardAt.w * 100) / 100}px`, '--dy': `${Math.round(f.uy * f.k * shardAt.w * 100) / 100}px` } as CSSProperties}
                />
              ))}
            </div>
          )}
          {fx.heroDead && !reduce.current && <div className="dim" />}
          {intro && (
            <div className="intro">
              <i />
              <i />
            </div>
          )}
          {dmgs.map((d) => (
            <div
              key={d.id}
              className={`dmg dmg--${d.at}`}
              onAnimationEnd={() => setDmgs((all) => all.filter((x) => x.id !== d.id))}
            >
              −1
            </div>
          ))}
          {ribbon && <div className="boss-ribbon pixel">{ribbon}</div>}
          <div
            className={`fighter fighter--hero${fx.heroAtk ? ' is-attacking' : ''}${fx.heroHurt ? ' is-hurt' : ''}${fx.heroDead ? ' is-defeated' : ''}`}
          >
            <div className="sprite" dangerouslySetInnerHTML={{ __html: heroSvg }} />
          </div>
          <div className="card boss-card pixel">
            <span className="card-name">{bossName}</span>
            <span className="card-row">
              <span className="hp-label">HP</span>
              <HpBar className="hp-bar boss-hp" hp={hp} max={total} />
            </span>
          </div>
          <div className="card hero-card pixel">
            <span className="card-name">HUNTER</span>
            <span className="card-row">
              <span className="hp-label">HP</span>
              <HpBar
                className={`hp-bar hero-hp${losing ? ' is-losing' : ''}${healing ? ' is-healing' : ''}`}
                hp={b.hearts}
                max={HEARTS}
                onAnimationEnd={(name) => {
                  if (name === 'hp-jolt') setLosing(false);
                  if (name === 'heal-flash') setHealing(false);
                }}
              />
            </span>
            <span className="card-row card-stats">
              <span>+{b.xp} XP</span>
              <span>
                Q {shownQ}/{total}
              </span>
            </span>
          </div>
        </div>
        <p className="boss-says">
          {endLine ? (
            <span className="end-line">{endLine}</span>
          ) : (
            <>
              {introLine ? (
                <>
                  <b className="appears">
                    <Typed text={APPEARS} n={n} />
                  </b>{' '}
                </>
              ) : (
                <>
                  <b>{bossName}:</b>{' '}
                </>
              )}
              {lead > 0 && (
                <span className="taunt">
                  <Typed text={boss.taunt} n={n - off} />{' '}
                </span>
              )}
              <span className="prompt">
                <Typed text={q.prompt} n={n - off - lead} />
              </span>
            </>
          )}
        </p>
      </div>
      <p className="sr-only">
        Boss HP {hp} of {total}, {hearts(b.hearts)} left, question {shownQ} of {total}, {b.xp} XP this run
      </p>
      <p className="sr-only" aria-live="polite">
        {say}
      </p>

      {b.phase !== 'clear' && (
        <div className="dialog-box" ref={boxRef} data-question={q.id} onKeyDown={onKey}>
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
