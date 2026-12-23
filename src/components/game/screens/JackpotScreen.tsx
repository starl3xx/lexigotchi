"use client";
/**
 * The Jackpot page (the phone's "Win" tab): the daily jackpot, then the weekly bounty
 * (BountySection). Lexigotchi reveals a secret word each day; hold it staked & awake → take the pot.
 * Each half is its own column from `lg`, the jackpot on the left; a phone stacks them, the jackpot
 * first. Its parts, in the order a player asks (starl3xx, 2026-11-29, "think through how players
 * will interact with this page"):
 *
 * 1. **How big, and when** (`Pot`): the pot, the next secret word face down and waiting
 *    (cards/WaitingFaceDown), and the countdown, large. In the game onchain the word is revealed
 *    by itself: the keeper's daily run calls Jackpot.resolve just after midnight UTC, which reveals
 *    the word and pays or rolls the pot over in one step. So there is nothing for a player to press,
 *    and the page shows no button. "Reveal today’s word" was the PRACTICE game's stand-in for that
 *    run (it has no keeper), and only the practice game has it ("Reveal it now").
 * 2. **Am I in?** (`RunningWords`): "Your 26 words in the running", every other word dimmed beside
 *    them, and the one tap that puts each back in.
 * 3. **What happened** (`RecentWords`): the latest days from the jackpot's own events (lib/world
 *    `scanDraws`): each word, its rarity, and who held it or how much rolled over.
 *
 * **The secret word is a card** (decisions.md #50, part 4; starl3xx: "it reinforces that a card
 * has to be held, not individual letters"): face down until it is revealed (cards/FaceDownCard,
 * which is given nothing about the word), then face up. A player who held it sees their own card:
 * their scene, their cases, their gilding.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Button, Card, Countdown, SectionTitle, TierBadge, TweenNumber } from "../primitives";
import { GameIcon } from "../GameIcon";
import { fmtWord, jackpotEligible, useGame, wordUnit, type OwnedWord } from "../state";
import { UsdLine } from "../UsdNote";
import { BountySection } from "./BountySection";
import { RunningWords } from "../RunningWords";
import { PlayerChip } from "../PlayerChip";
import { WaitingFaceDown } from "../../cards/WaitingFaceDown";
import { SceneFrame } from "../../scenes/SceneFrame";
import { useWordScene } from "../../scenes/useWordScene";
import type { Gild } from "../TileCharacter";
import { DEFAULT_SCENE } from "@/lib/scenes";
import { DRAW_GRACE_S, drawState } from "@/lib/jackpotDraws";
import { useTierOf } from "../useRarity";
import { useCanSpell } from "../useTodayPlan";
import { useOpenWord } from "../useDictionary";
import { useMyWallets } from "../useWorld";
import { dayDate, dayName, usePastWords, utcDay } from "../usePastWords";
import { HELD_DAY, HELD_DAY_SHORT, dropNote } from "@/lib/sets/copy";
import { closestLine, closestShort, closestWord, type Closest } from "@/lib/closestWord";
import { wordsToFeed } from "../feedAll";

/** Earlier days listed under the latest before "Show all". */
const EARLIER_SHOWN = 6;

/**
 * A card face up on the Jackpot page: it stands on the page as a card does, and it arrives without
 * changing size. A tap on it opens its word, as a tap on an earlier day's word does (starl3xx,
 * 2026-11-29: "seems weird to not be able to click it"). The card is INSIDE the button, never under
 * a button laid over it (the Bag's `.sc-open`): the winner's letters watch the pointer, and a
 * button over them would take the pointer away from them.
 */
function FaceUp({ word, wide = false, children }: { word: string; wide?: boolean; children: ReactNode }) {
  const openWord = useOpenWord();
  return (
    <button type="button" onClick={() => openWord(word)} aria-label={`Open ${word}`} className={`card-open mx-auto my-3 block w-full ${wide ? "max-w-[20rem]" : "max-w-[15rem]"}`}>
      <div className="card-stand animate-drop">
        <div className="card-corner overflow-hidden border-[3px] border-ink">{children}</div>
      </div>
    </button>
  );
}

/** The winner's own card, as they hold it: their scene, their cases, their gilding, and the letters cheering. */
function WonCard({ word }: { word: OwnedWord }) {
  const { scene } = useWordScene(word.word);
  const gild = Math.max(0, Math.min(5, Math.round(word.prestigeLevel))) as Gild;
  return (
    <FaceUp word={word.word} wide>
      <SceneFrame scene={scene} word={word.word} upper={word.upper} state="celebrate" gild={gild} tier={word.tier} watch />
    </FaceUp>
  );
}

/** Nobody's card: the word in the plain scene, in lowercase, with its rarity's frame. */
function PlainCard({ word }: { word: string }) {
  const tierOf = useTierOf();
  return (
    <FaceUp word={word}>
      <SceneFrame scene={DEFAULT_SCENE} word={word} upper={Array(word.length).fill(false)} tier={tierOf(word)} small animated={false} />
    </FaceUp>
  );
}

/** The wallets that are this player, lowercased, to find them among the winners. */
function useMe(): (address: string | undefined) => boolean {
  const wallets = useMyWallets();
  const lower = new Set([...wallets].map((a) => a.toLowerCase()));
  return (address) => !!address && lower.has(address.toLowerCase());
}

/**
 * When the next word is revealed. Onchain, from the jackpot's last day (lib/jackpotDraws
 * `drawState`, the bot's rule too): in the minutes after midnight, before the day's run has landed,
 * today's word is due and the countdown would point at tomorrow, so it says so instead.
 * `lastDay`: undefined in the practice game (no keeper to ask), null while the days aren't known.
 * Unknown is not "done": in those same minutes an unknown day gets no number at all, since today's
 * word may be out or not (Bugbot on #429). Later in the day the next reveal is the next midnight
 * whatever the days say, so the countdown stands.
 */
export function NextReveal({ lastDay }: { lastDay: number | null | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  const nowS = Math.floor(now / 1000);
  const at = typeof lastDay === "number" ? drawState(nowS, lastDay).state : null;
  if (lastDay === null && nowS % 86_400 < DRAW_GRACE_S)
    return (
      <div className="mt-1">
        <div className="font-display text-2xl font-extrabold">Just after midnight UTC</div>
        <p className="text-xs text-ink/70">Today’s word is revealed around now.</p>
      </div>
    );
  if (at === "due" || at === "behind")
    return (
      <div className="mt-1">
        <div className="font-display text-2xl font-extrabold">{at === "due" ? "Any minute now" : "Running late"}</div>
        <p className="text-xs text-ink/70">
          {at === "due" ? "Today’s word is being revealed." : "Today’s word hasn’t been revealed yet. Check back in a few minutes."}
        </p>
      </div>
    );
  return (
    <div className="mt-1">
      <div className="text-xs font-medium text-ink/70">{at === "never" ? "The first word is revealed in" : "Next word revealed in"}</div>
      {/* a figure, so the card's serif (decisions.md #66, part 3), and large: it's what the page is waiting for */}
      <Countdown className="fig block text-3xl leading-tight" />
      <div className="text-xs text-ink/70">just after midnight UTC</div>
    </div>
  );
}

/** The pot, the next secret word, and when it is revealed. The practice game reveals it by hand. */
function Pot({ lastDay, wonToday }: { lastDay: number | null | undefined; wonToday: ReactNode }) {
  const g = useGame();
  const { state } = g;
  const tierOf = useTierOf();
  const ownedAnswer = state.words.find((w) => w.word === state.jackpotWord);
  const won = state.jackpotRevealed && !!ownedAnswer && jackpotEligible(ownedAnswer);
  // the practice game's own day, revealed by hand; the game onchain never sets it (there the next word is always face down)
  const practiceRevealed = !state.chainBacked && state.jackpotRevealed;
  // the practice game's closest word, as the chain game's day entry says it (lib/closestWord)
  const closest = !state.chainBacked && !ownedAnswer ? closestWord(state.jackpotWord, state.words.map((w) => w.word), tierOf) : null;

  return (
    <Card tint="gold" className="overflow-hidden text-center">
      {wonToday}
      <div className="text-sm font-medium text-ink/70">Daily jackpot</div>
      {!practiceRevealed ? (
        <>
          <div className="fig my-1 text-4xl text-gold-deep">
            {state.potsKnown ? <TweenNumber value={state.jackpotPot} format={fmtWord} /> : "–"}
          </div>
          <div className="text-xs text-ink/70">{wordUnit(state)}</div>
          {/* the pot at the current $WORD price, in its own words (starl3xx, 2026-11-29; decisions.md #80) */}
          {state.potsKnown && <UsdLine word={state.jackpotPot} className="mt-0.5" />}
          <WaitingFaceDown
            label={state.chainBacked || process.env.NEXT_PUBLIC_DOCS_SHOTS === "1" ? "The next secret word: a card, face down" : "Today’s secret word: a card, face down"}
            className="mx-auto my-4 max-w-[15rem]"
          />
          <NextReveal lastDay={lastDay} />
          {!state.chainBacked && (
            <div data-practice-only>
              <Button
                full
                size="lg"
                variant="gold"
                className="mt-4"
                onClick={() => {
                  const res = g.revealJackpot();
                  if (res === "win") g.toast("JACKPOT! You held the word", "good");
                  else if (res === "lose")
                    g.toast(
                      ownedAnswer
                        ? "You hold it, but it wasn’t staked and awake, so it sat out"
                        : `Not your word today. It rolls over${closest ? `. ${closestShort(closest)}` : ""}`,
                      ownedAnswer ? "bad" : "info",
                    );
                }}
              >
                Reveal it now
              </Button>
              <p className="mt-2 text-xs text-ink/70">Practice only. In the real game the word is revealed by itself, just after midnight UTC.</p>
            </div>
          )}
        </>
      ) : won ? (
        <div className="py-2">
          {/* No burst here: the winner's card is under these words, and its letters cheer with
              their own engraved confetti (decisions.md #66, part 2). It was a bought icon that popped. */}
          <div className="font-display text-3xl font-extrabold text-gold-deep">JACKPOT!</div>
          <p className="text-sm text-ink/70">
            You held {state.jackpotWord}, staked &amp; awake. The pot is yours.
          </p>
          {ownedAnswer && <WonCard word={ownedAnswer} />}
        </div>
      ) : (
        <div className="py-2">
          <p className="text-sm text-ink/70">Today’s secret word was</p>
          {/* nobody's card: the word in the plain scene, in lowercase, with its rarity's frame */}
          <PlainCard word={state.jackpotWord} />
          <p className="text-sm">
            {ownedAnswer
              ? "You owned it, but it wasn’t staked and awake. Wake your words!"
              : "You didn’t hold it. The pot rolls over."}
          </p>
          {closest && <ClosestNote closest={closest} />}
          <Button full variant="ghost" className="mt-3" onClick={g.skipDay}>
            On to tomorrow →
          </Button>
        </div>
      )}
    </Card>
  );
}

/**
 * Whether the player's own copy of today's word is asleep now: the one case the care line names.
 * The line says only what is true now (an asleep word sits out the jackpot), never why the word sat
 * out at the reveal: its sleep clock runs while it's unstaked and goes with it when it's sold, so
 * a word staked or bought since may be asleep now and have sat out for another reason (Bugbot on
 * #585). The care line is the owner's alone (starl3xx, 2026-12-05): never in a post or a public place.
 */
function asleepNow(w: OwnedWord): boolean {
  return w.staked && !jackpotEligible(w);
}

/**
 * The player's word that shares the most letters with today's (lib/closestWord): their own card,
 * small, which opens the word, beside the line. Word play, never a near win.
 */
function ClosestNote({ closest }: { closest: Closest }) {
  const openWord = useOpenWord();
  const g = useGame();
  const mine = g.state.words.find((w) => w.word === closest.word);
  const { scene } = useWordScene(closest.word);
  if (!mine) return null;
  const gild = Math.max(0, Math.min(5, Math.round(mine.prestigeLevel))) as Gild;
  return (
    <div className="mt-3 flex items-center gap-3 border-t-2 border-ink/10 pt-3 text-left">
      <button type="button" onClick={() => openWord(closest.word)} aria-label={`Open ${closest.word}`} className="card-open w-28 shrink-0">
        <div className="card-stand sc-small">
          <div className="card-corner overflow-hidden border-2 border-ink">
            <SceneFrame scene={scene} word={mine.word} upper={mine.upper} gild={gild} tier={mine.tier} small animated={false} />
          </div>
        </div>
      </button>
      <p className="min-w-0 text-sm">{closestLine(closest)}</p>
    </div>
  );
}

/** The latest days: each word, its rarity, and who held it or how much rolled over. */
export function RecentWords() {
  const g = useGame();
  const { state } = g;
  const tierOf = useTierOf();
  const openWord = useOpenWord();
  const isMe = useMe();
  const { days, failed, profiles } = usePastWords();
  const [all, setAll] = useState(false);
  const unit = wordUnit(state);
  const today = utcDay(Date.now());

  let body: ReactNode;
  if (days === null) body = <p className="text-sm text-ink/70">{failed ? "The past words couldn’t be read just now." : "Reading the past words…"}</p>;
  else if (days.length === 0) body = <p className="text-sm text-ink/70">No word has been revealed yet. The first is revealed just after midnight UTC.</p>;
  else {
    const [top, ...earlier] = days;
    const held = top.word ? state.words.find((w) => w.word === top.word) : undefined;
    const iWon = isMe(top.winner);
    // Today's word only, once it is out, never a held day's (no `word`), never the winner's, and only
    // with the player's words read: unknown words are not "none in common" (lib/closestWord).
    const closest =
      top.day === today && top.word && !top.held && !iWon && !held && !state.wordsLoading && !state.wordsError
        ? closestWord(top.word, state.words.map((w) => w.word), tierOf)
        : null;
    const shown = all ? earlier : earlier.slice(0, EARLIER_SHOWN);
    body = (
      <>
        <div className="text-center">
          <div className="text-sm font-medium text-ink/70">{dayName(top.day, today)}</div>
          {top.word ? iWon && held ? <WonCard word={held} /> : <PlainCard word={top.word} /> : null}
          {top.word && (
            <div className="-mt-1 mb-1 flex justify-center">
              <TierBadge tier={tierOf(top.word)} />
            </div>
          )}
          <p className="text-sm">
            {top.held ? (
              // Held back in a set (decisions.md #97): never the word, the set, or when it comes.
              <>
                {HELD_DAY} {fmtWord(top.rolled ?? 0)} {unit} rolled over to the next day.
              </>
            ) : null}
            {!top.word && !top.held && "That day’s word couldn’t be read. "}
            {top.held ? null : top.winner ? (
              iWon ? (
                <>You held it, staked and awake, and won {fmtWord(top.amount ?? 0)} {unit}.</>
              ) : (
                <>
                  <PlayerChip address={top.winner} profile={profiles[top.winner]} size={18} /> held it, staked and awake, and won {fmtWord(top.amount ?? 0)} {unit}.
                </>
              )
            ) : held && top.day === today && asleepNow(held) ? (
              <>
                Nobody held it, staked and awake, so {fmtWord(top.rolled ?? 0)} {unit} rolled over. Yours is asleep now, and an asleep word sits out the jackpot.
                {/* A revealed word is never drawn again, so the care is for every word: and only where this wallet can wake it, as its owner or its caretaker (Bugbot on #585). */}
                {wordsToFeed([held]).length > 0 && <> Wake your words every day to keep them in the running.</>}
              </>
            ) : held ? (
              <>It’s yours now, but it wasn’t staked and awake when it was revealed, so {fmtWord(top.rolled ?? 0)} {unit} rolled over.</>
            ) : (
              <>Nobody held it, staked and awake, so {fmtWord(top.rolled ?? 0)} {unit} rolled over to the next day.</>
            )}
          </p>
          {top.drop && <p className="mt-1 text-xs text-ink/70">{top.word}, {dropNote(top.drop)}.</p>}
          {closest && <ClosestNote closest={closest} />}
        </div>
        {shown.length > 0 && (
          <ul className="mt-3 divide-y-2 divide-ink/10 border-t-2 border-ink/10">
            {shown.map((d) => (
              <li key={d.day} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 text-sm">
                <span className="fact w-12 shrink-0 text-xs text-ink/70">{dayDate(d.day)}</span>
                {d.word ? (
                  <>
                    <button onClick={() => openWord(d.word!)} className="font-medium underline-offset-2 hover:underline">
                      {d.word}
                    </button>
                    <TierBadge tier={tierOf(d.word)} />
                    {d.drop && <span className="text-xs text-ink/70">{dropNote(d.drop)}</span>}
                  </>
                ) : (
                  <span className="text-ink/70">{d.held ? HELD_DAY_SHORT : "–"}</span>
                )}
                <span className="ml-auto inline-flex min-w-0 items-center gap-1 text-xs text-ink/70">
                  {d.winner ? (
                    <>
                      {isMe(d.winner) ? "you won" : <>won by <PlayerChip address={d.winner} profile={profiles[d.winner]} size={16} /></>}
                      <span className="fact text-ink">{fmtWord(d.amount ?? 0)}</span>
                    </>
                  ) : (
                    <>
                      rolled over <span className="fact text-ink">{fmtWord(d.rolled ?? 0)}</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {!all && earlier.length > EARLIER_SHOWN && (
          <button onClick={() => setAll(true)} className="mt-1 w-full border-t-2 border-ink/10 pt-2 text-left text-xs font-medium text-ink/70 underline">
            Show all {days.length}
          </button>
        )}
        <p className="mt-2 text-xs text-ink/70">A revealed word is never drawn again.</p>
      </>
    );
  }

  return (
    <Card>
      <SectionTitle>Recent jackpot words</SectionTitle>
      {body}
    </Card>
  );
}

export function JackpotScreen() {
  const g = useGame();
  const { state } = g;
  const canSpell = useCanSpell();
  const isMe = useMe();
  const { days } = usePastWords();
  const latest = days?.[0];
  // Onchain, a player who held today's word sees it before anything else.
  const wonToday =
    state.chainBacked && latest && latest.day === utcDay(Date.now()) && isMe(latest.winner) ? (
      <div className="mb-3 rounded-xl border-2 border-ink bg-card px-3 py-2">
        <div className="font-display text-2xl font-extrabold text-gold-deep">JACKPOT!</div>
        <p className="text-sm">
          {latest.word ? `${latest.word} was today’s word` : "Today’s word was yours"}, and you held it, staked and awake:{" "}
          {fmtWord(latest.amount ?? 0)} {wordUnit(state)} is yours.
        </p>
      </div>
    ) : null;

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
      {/* the jackpot's column */}
      <div className="space-y-3 lg:space-y-4">
        <Pot lastDay={state.chainBacked ? (days ? (days[0]?.day ?? 0) : null) : undefined} wonToday={wonToday} />

        <RunningWords
          words={state.words}
          heading={(n) => (n === null || n === 0 ? "Your words in the running" : n === 1 ? "Your word in the running" : `Your ${n} words in the running`)}
          intro="Every word that is staked and awake is in the running. If it’s the next secret word, the whole pot is yours."
          sitsOut="the jackpot"
          putIn="in the running"
          empty={
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-[1_1_12rem] text-sm">No words yet. Spell one and stake it to get in.</p>
              <Button size="sm" variant={canSpell ? "teal" : "primary"} onClick={() => g.nav(canSpell ? "claim" : "mint")}>
                {canSpell ? "Spell a word" : "Get letters"}
              </Button>
            </div>
          }
        >
          {canSpell && state.words.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <p className="min-w-0 flex-[1_1_12rem] text-sm leading-snug">Your letters spell another word. Spell it and stake it for one more in the running.</p>
              <Button size="sm" variant="teal" onClick={() => g.nav("claim")}>
                Spell
              </Button>
            </div>
          )}
        </RunningWords>

        {/* LHAW bonus teaser: the practice game only. The bonus pool is a planned Phase-1 addition
            (decisions.md, "Jackpot architecture"); no contract pays it, so the real game must not
            promise it. The LHAW page already says each game pays its own pot. */}
        {!state.chainBacked && (
          <div data-practice-only>
            <Card className="bg-teal/10">
              <div className="flex items-start gap-2">
                <GameIcon name="gift" size={22} className="shrink-0" />
                <div>
                  <div className="font-display font-extrabold">Bonus: Let’s Have A Word!</div>
                  <p className="text-xs text-ink/70">
                    When an LHAW round’s secret word is one you simply <em>own</em>, you take a separate bonus pool. No
                    staking required.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        <RecentWords />
      </div>

      <BountySection />
    </div>
  );
}
