"use client";
/**
 * Interactive card & dictionary playground on the landing page (./LandingPage): visitors type any
 * five-letter word from the canonical dictionary (or tap a quick pick), try live card faces, raise
 * the word from lowercase to UPPERCASE to Holographic, and flip between front and back.
 *
 * Uses only live, released faces (never anything in tests/faces-not-out-yet.test.ts) and derives
 * every rarity tier and tier count from src/lib/economy.ts. Zero wallet imports, and no word list:
 * only the words on offer (decisions.md #111).
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CardTurn } from "@/components/cards/CardTurn";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import { TierMark } from "@/components/game/TierMark";
import type { Gild } from "@/components/game/TileCharacter";
import { ArrowRight } from "@/components/game/ui/icons";
import { HOUSE_WORD } from "@/lib/examples";
import { useWordLookup } from "@/components/game/useWordLookup";
import { NO_COLLAB, tierCountsWith, tierWith } from "@/lib/rarity";
import { isShopScene, type SceneId } from "@/lib/scenes";
import { showcaseBackPath, showcaseWordText } from "@/lib/showcase";
import { cleanQuery, searchWords } from "./WordSearch";
import { useOfferedWords } from "./useOfferedWords";
import { heldLine } from "@/lib/sets/copy";
import { PRELAUNCH } from "@/lib/site";
import { wordPlayPath } from "@/lib/gameLinks";
import { NETWORK } from "@/lib/onchain/network";
import { fmtWord } from "@/lib/wordAmount";
import type { WordAvailability } from "@/lib/wordAvailability";
import { useWordAvailability } from "./useWordAvailability";

const PLAYGROUND_FACES: readonly { id: SceneId; name: string }[] = [
  { id: "marquee", name: "Marquee" },
  { id: "stage", name: "Stage" },
  { id: "bookshelf", name: "Bookshelf" },
  { id: "spring", name: "Spring" },
  { id: "trophy", name: "Trophy Case" },
  { id: "space", name: "Outer Space" },
];

type FinishId = "lower" | "upper" | "holo";
const FINISHES: readonly { id: FinishId; label: string; upper: boolean[]; gild: Gild }[] = [
  { id: "lower", label: "lowercase", upper: [false, false, false, false, false], gild: 0 },
  { id: "upper", label: "UPPERCASE", upper: [true, true, true, true, true], gild: 0 },
  { id: "holo", label: "Holographic", upper: [true, true, true, true, true], gild: 5 },
];

/**
 * The server's quick picks, asked once when `ask` (the page had none): undefined while the answer is
 * on its way, null when there is none (the route couldn't tell, or the request failed).
 */
function useServedPicks(ask: boolean): readonly string[] | null | undefined {
  const [picks, setPicks] = useState<readonly string[] | null | undefined>(undefined);
  useEffect(() => {
    if (!ask) return;
    let live = true;
    fetch("/api/dictionary/examples")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { ok?: boolean; quick?: unknown } | null) => {
        if (live) setPicks(j?.ok && Array.isArray(j.quick) ? j.quick.filter((w): w is string => typeof w === "string") : null);
      })
      .catch(() => {
        if (live) setPicks(null);
      });
    return () => {
      live = false;
    };
  }, [ask]);
  return picks;
}

/**
 * `initial` and `quick` are the page's examples, picked on the server from the words the game
 * offers (decisions.md #111; `lib/examples`). `quick` null: they couldn't be read there, so the
 * playground asks the server for its picks (`GET /api/dictionary/examples`; the pool never comes
 * to the browser), and `initial` is the house card.
 */
export function LandingCardPlayground({
  initial,
  quick: quickFromPage,
  live,
  availability: initialAvailability = null,
}: {
  initial: string;
  quick: readonly string[] | null;
  live?: boolean;
  availability?: Readonly<Record<string, WordAvailability>> | null;
}) {
  // The box starts empty on the house card, which is no dictionary word to search for.
  const [query, setQuery] = useState(initial === HOUSE_WORD ? "" : initial);
  const [word, setWord] = useState(initial);
  const [face, setFace] = useState<SceneId>("marquee");
  const [finishId, setFinishId] = useState<FinishId>("upper");
  const [flipped, setFlipped] = useState(false);

  const finish = FINISHES.find((f) => f.id === finishId) ?? FINISHES[1];
  const faceMeta = PLAYGROUND_FACES.find((f) => f.id === face) ?? PLAYGROUND_FACES[0];
  const tier = tierWith(word, NO_COLLAB);
  const tierTotal = tierCountsWith(NO_COLLAB)[tier];
  const text = showcaseWordText(word, finish.upper);
  const backSrc = showcaseBackPath(text, finish.gild || undefined);

  // Only the words the game offers (decisions.md #111): a word held back for a set is never drawn,
  // suggested, or found here. Nothing is suggested until they are known.
  const { words: pool, offered } = useOfferedWords();
  const matches = useMemo(() => (pool && query.length > 0 && query.length < 5 ? searchWords(query, pool).slice(0, 12) : []), [query, pool]);
  // A whole word the game doesn't offer: no word, or a word held back for a set (one line, and no
  // card)? The server says (decisions.md #111: the browser has only the words on offer), and
  // nothing is said until it has.
  const typed = useWordLookup(offered !== null && query.length === 5 && !offered.has(query) ? query : null);
  const notInDict = query.length === 5 && typed?.status === "none";
  const held = query.length === 5 && offered !== null && !offered.has(query) && typed !== null && typed.status !== "none";
  // The picks: the page's, or, when the page had none, the server's (`GET /api/dictionary/examples`:
  // the pool stays on the server, decisions.md #111), each checked again against this browser's read.
  // None while neither is known.
  const served = useServedPicks(quickFromPage === null);
  const quick = useMemo(() => {
    const from = quickFromPage ?? served ?? [];
    return offered ? from.filter((w) => offered.has(w)) : from;
  }, [quickFromPage, served, offered]);
  // Once the words on offer are known: a whole word typed before they were is drawn now (Bugbot on
  // #526), and a card that isn't offered (the house card, or a page made before a change) moves to
  // the first pick.
  useEffect(() => {
    if (!offered) return;
    if (query.length === 5 && offered.has(query) && query !== word) {
      setWord(query);
      return;
    }
    if (offered.has(word)) return;
    if (quickFromPage === null && served === undefined) return; // the server's picks are on their way
    const next = quick[0] ?? pool?.[0];
    if (!next) return;
    setWord(next);
    if (query === word || query === "") setQuery(next);
  }, [offered, word, query, quick, pool, quickFromPage, served]);

  const rootRef = useRef<HTMLDivElement>(null);
  const [nearView, setNearView] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setNearView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNearView(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!nearView && !flipped) return;
    const t = window.setTimeout(() => {
      new Image().src = backSrc;
    }, 400);
    return () => window.clearTimeout(t);
  }, [backSrc, nearView, flipped]);

  // Live ownership + Market status for offered words whenever live checks are enabled (even if
  // the SSR seed map was null due to a transient batch read failure or missing examples). Never
  // runs on practice/undeployed builds or held-back words.
  const liveOn = live ?? initialAvailability !== null;
  const isOfferedWord = word !== HOUSE_WORD && (offered ? offered.has(word) : initialAvailability !== null && word in initialAvailability);
  const { availability: wordStatus, loading: statusLoading } = useWordAvailability(isOfferedWord ? word : null, {
    initial: initialAvailability,
    enabled: liveOn && isOfferedWord,
  });
  const playHref = word === HOUSE_WORD ? "/play" : wordPlayPath(word);
  const unit = NETWORK.isTestnet ? "test $WORD" : "$WORD";
  const ctaLabel =
    wordStatus?.state === "unclaimed"
      ? `Claim ${word}`
      : wordStatus?.state === "owned" && wordStatus.salePriceWord !== null
        ? `See ${word} on the Market`
        : "Get your free letters";
  const pickWord = (next: string) => {
    setQuery(next);
    setWord(next);
    setFlipped(false);
  };

  return (
    <div ref={rootRef} className="mt-10 grid items-start gap-8 lg:grid-cols-[1.15fr_1fr]">
      {/* Live interactive card */}
      <div className="flex flex-col gap-3">
        <div className="w-full" style={{ "--card-sx": "6px", "--card-sy": "6px" } as React.CSSProperties}>
          <CardTurn
            name={word}
            tier={tier}
            framed
            className="card-stand w-full"
            flipped={flipped}
            onFlip={setFlipped}
            front={
              <SceneFrame
                scene={face}
                word={word}
                upper={finish.upper}
                tier={tier}
                gild={finish.gild}
                watch
                animated={!flipped}
              />
            }
            back={
              // eslint-disable-next-line @next/next/no-img-element -- engraved 16:9 card back rendered by /s/<word>/back
              <img
                src={backSrc}
                width={1200}
                height={675}
                decoding="async"
                alt={`The back of ${text}’s card.`}
                className="block h-full w-full"
                draggable={false}
              />
            }
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink/70 sm:text-sm">
          <span className="inline-flex items-center gap-1.5">
            <TierMark tier={tier} size={14} />
            <span className="font-medium text-ink">{word}</span>
            <span>·</span>
            <span className="fact">
              One of {tierTotal.toLocaleString("en-US")} {tier} words · {faceMeta.name}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="press rounded-lg border-2 border-ink bg-card px-3 py-1 text-xs font-medium text-ink shadow-[2px_2px_0_#1b1714]"
          >
            {flipped ? "Show front" : "Flip to back"}
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="cel space-y-5 rounded-2xl bg-card p-6">
        <div>
          <label htmlFor="landing-word-input" className="block font-display text-sm font-medium text-ink">
            Try any 5-letter dictionary word
          </label>
          <input
            id="landing-word-input"
            type="search"
            value={query}
            onChange={(e) => {
              const cleaned = cleanQuery(e.target.value);
              setQuery(cleaned);
              if (cleaned.length === 5 && offered?.has(cleaned)) {
                setWord(cleaned);
                setFlipped(false);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches.length > 0) {
                e.preventDefault();
                pickWord(matches[0]);
              }
            }}
            placeholder="Type 5 letters…"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={5}
            className="mt-2 w-full rounded-xl border-2 border-ink bg-card px-3.5 py-2.5 font-display text-base font-medium tracking-wide placeholder:font-body placeholder:font-normal placeholder:tracking-normal placeholder:text-ink/40"
          />
          {notInDict && (
            <p className="mt-2 text-xs text-candy-ink" aria-live="polite">
              {query} isn’t in the dictionary. Try another 5-letter word or pick one below.
            </p>
          )}
          {held && (
            <p className="mt-2 text-xs text-ink/70" aria-live="polite">
              {heldLine(query)}
            </p>
          )}
          {matches.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Matching words">
              {matches.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={word === m}
                  onClick={() => pickWord(m)}
                  className={`chip-bounce rounded-lg border-2 border-ink px-2 py-0.5 text-xs font-medium ${
                    word === m ? "bg-ink text-paper" : "bg-paper text-ink"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Sample words">
            <span className="mr-0.5 text-xs text-ink/70">Try:</span>
            {quick.map((w) => {
              const active = word === w;
              return (
                <button
                  key={w}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickWord(w)}
                  className={`chip-bounce rounded-lg border-2 border-ink px-2.5 py-0.5 text-xs font-medium ${
                    active ? "bg-ink text-paper" : "bg-paper text-ink"
                  }`}
                >
                  {w}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <h3 className="font-display text-sm font-extrabold">
            Choose a card face <span className="font-body text-xs font-normal text-ink/70">(unlock as you spell, or grab in the Shop)</span>
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Card faces">
            {PLAYGROUND_FACES.map((f) => {
              const active = face === f.id;
              const shop = isShopScene(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFace(f.id);
                    setFlipped(false);
                  }}
                  className={`chip-bounce rounded-xl border-2 border-ink px-2.5 py-1.5 text-left text-xs font-medium ${
                    active ? "bg-ink text-paper" : "bg-paper text-ink"
                  }`}
                >
                  {f.name}
                  {shop && (
                    <>
                      {" "}
                      <span className={active ? "text-paper/70" : "text-ink/70"}>· Shop</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <h3 className="font-display text-sm font-extrabold">Raise and ascend</h3>
          <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Card finish">
            {FINISHES.map((f) => {
              const active = finishId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFinishId(f.id);
                    setFlipped(false);
                  }}
                  className={`chip-bounce rounded-xl border-2 border-ink px-2 py-1.5 text-xs font-medium ${
                    active ? "bg-ink text-paper" : "bg-paper text-ink"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink/15 pt-4">
          <div className="min-w-0 flex-1 text-xs leading-snug text-ink/70" aria-live="polite">
            {wordStatus?.state === "unclaimed" ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border-[1.25px] border-teal-ink/40 bg-wash-teal px-2 py-0.5 font-medium text-teal-ink">
                  Unclaimed
                </span>
                <span>Nobody owns {word} yet.</span>
              </span>
            ) : wordStatus?.state === "owned" && wordStatus.salePriceWord !== null ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border-[1.25px] border-gold-deep/40 bg-wash-gold px-2 py-0.5 font-medium text-gold-ink">
                  For sale
                </span>
                <span>
                  Listed by{" "}
                  <Link href={`/c/${encodeURIComponent(wordStatus.collectorSlug)}`} className="font-medium text-ink underline hover:text-candy">
                    {wordStatus.ownerLabel}
                  </Link>{" "}
                  for <span className="fact text-ink">{fmtWord(wordStatus.salePriceWord)}</span> {unit}.
                </span>
              </span>
            ) : wordStatus?.state === "owned" ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border-[1.25px] border-ink/25 bg-card px-2 py-0.5 font-medium text-ink/70">
                  Owned
                </span>
                <span>
                  Held by{" "}
                  <Link href={`/c/${encodeURIComponent(wordStatus.collectorSlug)}`} className="font-medium text-ink underline hover:text-candy">
                    {wordStatus.ownerLabel}
                  </Link>
                  {" · "}
                  <Link href={`/s/${word}`} className="font-medium text-teal-ink underline hover:text-candy">
                    View card
                  </Link>
                </span>
              </span>
            ) : statusLoading ? (
              <span>Checking {word}…</span>
            ) : (
              <span>Like how {word} looks?</span>
            )}
          </div>
          {!PRELAUNCH && (
            <Link
              href={playHref}
              prefetch={false}
              className="press inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-xl border-[3px] border-ink bg-candy-deep px-4 py-2 font-display text-sm font-extrabold text-paper [--sh:3px] [box-shadow:3px_3px_0_#1b1714]"
            >
              {ctaLabel}
              <ArrowRight weight="bold" size={16} aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
