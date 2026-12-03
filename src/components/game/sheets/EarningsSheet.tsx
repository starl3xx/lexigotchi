"use client";
/**
 * Your earnings: what the player's words have earned, word by word, and how earning works
 * (mindlessmonk, 2026-11-25: "is there a place to see how much has been earned so far?").
 *
 * Earnings are paid automatically (decisions.md #16), so this sheet is a record, not a to-do: the
 * total, the latest payout, each word's share and what would make it earn more. "Collect" shows
 * only when a share wasn't paid out by itself (the payout failed or is late).
 */
import { useMemo, useState } from "react";
import { Button, Card, Pill, Sheet, TweenNumber } from "../primitives";
import { WordTiles, careState } from "../LetterTile";
import { CircleNotch, DownloadSimple, FarcasterArch, ShareNetwork, XLogo } from "../ui/icons";
import { CopyLink } from "../CopyLink";
import { GameIcon } from "../GameIcon";
import { fmtWord, hunger, usdApprox, useGame, wordUnit, type OwnedWord } from "../state";
import { CheatLink } from "../CheatLink";
import { earningStatus, payoutPhrase, payoutTimeLocal, payoutWhen, type EarningStatus } from "../earnings";
import { usePostToX, useSaveImage, useShare } from "../useShare";
import { useWordScene } from "../../scenes/useWordScene";
import { DEFAULT_PARAMS } from "@/lib/params";
import { NETWORK } from "@/lib/onchain/network";
import { showcaseWordText } from "@/lib/showcase";
import { decodeSnapshot, earningsCardPath, earningsPostText, earningsShareUrl, type EarningsShareLook } from "@/lib/earningsShare";

const STATUS: Record<EarningStatus["kind"], { label: (s: EarningStatus) => string; tone: string }> = {
  earning: { label: () => "earning", tone: "bg-gold/20 text-gold-ink" },
  half: { label: () => "sleepy: half", tone: "bg-gold/10 text-gold-ink" },
  paused: { label: () => "asleep: paused", tone: "bg-candy/10 text-candy-ink" },
  unstaked: { label: () => "stake to earn", tone: "bg-card text-ink/70" },
  raise: { label: (s) => (s.kind === "raise" ? `raise ${s.left} letter${s.left === 1 ? "" : "s"}` : ""), tone: "bg-card text-ink/70" },
};

/** Earning words first (biggest earners first), then the rest, best placed to earn first. */
const RANK: Record<EarningStatus["kind"], number> = { earning: 0, half: 1, paused: 2, unstaked: 3, raise: 4 };

export function EarningsSheet() {
  const g = useGame();
  const { state } = g;
  const e = g.earnings;
  const mine = state.words;
  const rows = mine
    .map((w) => ({ w, s: earningStatus(w, hunger(w)), earned: e?.byWord[w.word] }))
    .sort(
      (a, b) =>
        (b.earned?.total ?? 0) - (a.earned?.total ?? 0) ||
        RANK[a.s.kind] - RANK[b.s.kind] ||
        (a.s.kind === "raise" && b.s.kind === "raise" ? a.s.left - b.s.left : 0) ||
        a.w.word.localeCompare(b.w.word),
    );
  const when = e?.latestAt ? payoutWhen(e.latestAt) : null;
  const waiting = g.claimables.reduce((a, c) => a + c.amount, 0);
  const half = Math.round(DEFAULT_PARAMS.care.peckishYieldFactor * 100);
  // Share (lib/earningsShare.ts): only with the server's signed snapshot, and a word whose card lies
  // beside the tag. The list's first word is the one pictured: the player's top earner.
  const [sharing, setSharing] = useState(false);
  const hero = rows[0]?.w;

  return (
    <Sheet open onClose={g.closeSheet} title="Your earnings">
      <Card tint="gold" className="text-center">
        <div className="flex items-center justify-center gap-1.5 text-ink/70">
          <GameIcon name="wordCoin" size={18} />
          <span className="text-sm font-medium">Earned by your words</span>
        </div>
        {e ? (
          <>
            <div className="fig mt-1 text-4xl text-gold-deep">
              <TweenNumber value={e.total} format={fmtWord} />
            </div>
            <div className="text-sm text-ink/70">
              {wordUnit(state)}
              {usdApprox(e.total) ? ` · ${usdApprox(e.total)}` : ""}
            </div>
            <div className="mt-1 text-sm">
              {when && e.latest > 0 ? (
                <>
                  <strong className="text-gold-ink">+{fmtWord(e.latest)}</strong> {payoutPhrase(when)}
                </>
              ) : when ? (
                // the latest payout paid other players' words, not these: say so, never "+0"
                <span className="text-ink/70">Nothing earned {payoutPhrase(when)}</span>
              ) : (
                <span className="text-ink/70">No payouts yet</span>
              )}
            </div>
          </>
        ) : (
          <p aria-busy className="py-3 text-sm text-ink/70">
            Adding up your earnings…
          </p>
        )}
      </Card>
      <p className="mt-2 text-center text-xs text-ink/70">
        {state.chainBacked
          ? `Paid every day at ${payoutTimeLocal()} your time, straight to the wallet that holds each word. Nothing to collect.`
          : "In practice, your words are paid each time you skip to the next day."}
      </p>

      {g.earningsShare && hero && (
        <>
          <Button full variant={sharing ? "ink" : "ghost"} className="mt-3" aria-expanded={sharing} onClick={() => setSharing((on) => !on)}>
            <ShareNetwork /> Share
          </Button>
          {/* Mounted only when asked for: it draws the card, and saving fetches it ahead on phones. */}
          {sharing && <ShareEarnings token={g.earningsShare} hero={hero} />}
        </>
      )}

      {/* the rare share that didn't go out by itself */}
      {waiting > 0 && (
        <Card className="mt-3 text-sm">
          <p>
            <strong>{fmtWord(waiting)} $WORD</strong> hasn’t been paid out yet. It goes out by itself with the next payout, or you can collect it now.
          </p>
          <Button full variant="teal" className="mt-2" onClick={() => g.claimEarnings()}>
            Collect {fmtWord(waiting)}
          </Button>
        </Card>
      )}

      <div className="mt-4 mb-2 font-display font-extrabold">Your words</div>
      {rows.length === 0 ? (
        <p className="py-2 text-sm text-ink/70">Spell a word, raise all 5 letters to UPPERCASE, and stake it. Then it earns $WORD every day.</p>
      ) : (
        <div className="space-y-2">
          {rows.map(({ w, s, earned }) => (
            <WordRow key={w.word} word={w} status={s} total={earned?.total ?? 0} latest={earned?.latest ?? 0} when={when} />
          ))}
        </div>
      )}
      {e && e.bounty > 0 && (
        <div className="cel-sm mt-2 flex items-center justify-between rounded-xl bg-card px-3 py-2 text-sm">
          <span className="font-medium">Theme bounties</span>
          <span className="fig text-gold-ink">{fmtWord(e.bounty)}</span>
        </div>
      )}

      <div className="mt-4 rounded-xl bg-paper-dark/40 p-3 text-xs text-ink/70">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="font-display text-sm font-extrabold text-ink">How earning works</span>
          <CheatLink focus="rates" label="Tier rates" />
        </div>
        <ul className="list-disc space-y-1 pl-4">
          <li>A word earns once all 5 letters are UPPERCASE and it’s staked.</li>
          <li>Awake, it earns a full share. Sleepy, {half}%. Asleep, nothing until you wake it.</li>
          <li>Each day’s payout is split between every earning word. Rarer words get bigger shares.</li>
        </ul>
      </div>
    </Sheet>
  );
}

/**
 * Share the earnings as a word shares itself (cards/WordSheetCard): X first, Farcaster second, or
 * keep the picture. The link's card is drawn by the server from ITS numbers (the signed token), so
 * the post's words read the token too, never this screen's fresher sums: the picture and the
 * sentence always say the same amount. The player's top word's card lies beside the tag.
 */
function ShareEarnings({ token, hero }: { token: string; hero: OwnedWord }) {
  const share = useShare();
  const postToX = usePostToX();
  const { scene } = useWordScene(hero.word);
  const snapshot = useMemo(() => decodeSnapshot(token.slice(0, token.lastIndexOf("."))), [token]);
  const look: EarningsShareLook = { hero: showcaseWordText(hero.word, hero.upper), scene, tz: -new Date().getTimezoneOffset() };
  // The picture that travels alone is 16:9 and carries the game's name in a corner.
  const picture = earningsCardPath(token, "wide", look, true);
  const { save: saveImage, saving: savingImage } = useSaveImage(picture, "lexigotchi-earnings.png");
  if (!snapshot) return null;
  const words = (on: "x" | "fc") => earningsPostText(snapshot, { testnet: NETWORK.isTestnet, hero: hero.word, on });
  const url = earningsShareUrl(token, look);
  return (
    <div className="mt-2 space-y-2 rounded-2xl border-2 border-ink bg-card p-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={picture}
        width={1200}
        height={675}
        alt={`${hero.word}’s card, beside a tag that says what your words have earned`}
        className="block h-auto w-full rounded-xl border-2 border-ink bg-paper-dark/40"
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" className="min-w-0 flex-1" onClick={() => postToX({ text: words("x"), url })}>
          <XLogo weight="bold" /> Post my earnings on X
        </Button>
        <CopyLink url={url} compact />
      </div>
      {/* The same wait as a word's card: X reads a new link before it shows the picture. */}
      <p className="text-center text-xs text-ink/70">X adds the picture once it reads the link.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={() => share({ text: words("fc"), embed: url })}>
          <FarcasterArch /> Cast
        </Button>
        <Button variant="ghost" disabled={savingImage} aria-busy={savingImage || undefined} onClick={() => void saveImage()}>
          {savingImage ? <CircleNotch weight="bold" className="animate-spin" /> : <DownloadSimple weight="bold" />}
          {savingImage ? "Saving image…" : "Save image"}
        </Button>
      </div>
    </div>
  );
}

function WordRow({ word, status, total, latest, when }: { word: OwnedWord; status: EarningStatus; total: number; latest: number; when: string | null }) {
  const g = useGame();
  const st = STATUS[status.kind];
  return (
    <button
      onClick={() => g.openSheet({ kind: "word", word: word.word })}
      className="cel-sm press flex w-full items-center gap-2.5 rounded-xl bg-card px-3 py-2 text-left"
    >
      <WordTiles word={word.word} upper={word.upper} size={20} state={careState(word)} tier={word.tier} still />
      <span className="min-w-0 flex-1">
        <span className="block font-display font-extrabold">{word.word}</span>
        <Pill className={st.tone}>{st.label(status)}</Pill>
      </span>
      <span className="text-right leading-tight">
        <span className="fig block">{total > 0 ? fmtWord(total) : "–"}</span>
        {latest > 0 && when && (
          <span className="block text-xs font-medium text-gold-ink">
            +{fmtWord(latest)} {when}
          </span>
        )}
      </span>
    </button>
  );
}
