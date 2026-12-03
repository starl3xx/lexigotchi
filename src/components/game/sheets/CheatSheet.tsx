"use client";
/**
 * Cheat sheet: the core loop on one screen, behind the header's "?" (and the desktop rail's link).
 *
 * starl3xx asked for "basically the onboarding flow (written for maximum understanding and minimal
 * confusion) but as a popup". It follows the premise in the messaging guide (docs/messaging.md,
 * decisions.md #24): collect letters, raise them, spell words only you can own, and keep them fed,
 * where every staked, fed word is in the running for the jackpot but only all-UPPERCASE ones earn
 * $WORD. The intro tells a story once; this is what a player checks mid-game. Prices are the live
 * ones (g.price), and the care thresholds and free letters come from params, so the sheet can't
 * drift from the contracts.
 */
import type { ReactNode } from "react";
import { Button, Sheet } from "../primitives";
import { GameIcon } from "../GameIcon";
import { fmtWord, useGame, wordAndUsd } from "../state";
import { ROUND_MAX } from "../rollRound";
import { UsdNote } from "../UsdNote";
import { useOnboarding } from "../Onboarding";
import { useOpenUrl } from "../useShare";
import { usePublicProfile } from "../useProfile";
import { DOCS_URL } from "@/lib/site";
import { DEFAULT_PARAMS } from "@/lib/params";
import { TIERS } from "@/lib/economy";
import { claimLadderLive } from "@/lib/claimFee";
import { FREE_DAILIES, FREE_PACK, days } from "@/lib/howItWorks";

export function CheatSheet() {
  const g = useGame();
  const openUrl = useOpenUrl();
  const { replay } = useOnboarding();
  // Each way into the daily (and each way to be reminded) shows only while the server has it switched on.
  const { xEnabled, emailEnabled, telegramEnabled, profilesEnabled } = usePublicProfile();
  const amount = (w: number) => wordAndUsd(g.state, w);
  const price = (item: Parameters<typeof g.price>[0]) => amount(g.price(item));
  // The claim fee by rarity (decisions.md #60), where this network charges it.
  const ladder = claimLadderLive();
  const { peckishAfterDays, hungryAfterDays } = DEFAULT_PARAMS.care;

  return (
    <Sheet open onClose={g.closeSheet} title="Cheat sheet">
      <p className="mb-4 text-sm text-ink/70">
        The whole game in four steps: collect letters, raise them, spell words only you can own, and wake them every day.
      </p>
      <UsdNote className="-mt-3 mb-4" />

      <div className="space-y-3">
        <Step n={1} icon={<GameIcon name="pack" size={18} />} title="Collect letters">
          <li>
            <strong>
              Free to start: a pack of {FREE_PACK} plus {FREE_DAILIES} free daily letters.
            </strong>{" "}
            To unlock them, tap your picture and link Farcaster{xEnabled ? " or X," : ""} or verify your wallet with
            Coinbase. Take one daily letter a day until you’ve had {FREE_DAILIES}.
          </li>
          <li>
            <strong>Or buy a pack of {FREE_PACK}</strong> anytime: {price("pack")}.
          </li>
          <li>Every letter is a little character, and every one arrives lowercase.</li>
          {profilesEnabled && (
            <li>
              <strong>Play with more than one wallet?</strong> Link them in your profile: one collection and one set of
              free letters between them. Your letters live onchain in each wallet, so choose one game wallet and
              keep everything there.
            </li>
          )}
        </Step>

        <Step n={2} icon={<GameIcon name="roll" size={18} />} title="Raise them">
          <li>
            <strong>Roll a letter</strong> to raise it to UPPERCASE: {price("roll")} a roll. A miss never
            hurts the letter, and every miss raises your odds on the next roll.
          </li>
          <li>Roll loose letters, or the letters inside a word you own: whichever you like first.</li>
          {g.rollRounds && (
            <li>
              <strong>Roll several at once</strong> from your Collection or right inside a word card: up to {ROUND_MAX}{" "}
              different letters in one go, each on its own odds and at one roll’s price. Get lucky and they all come up
              UPPERCASE.
            </li>
          )}
        </Step>

        <Step n={3} icon={<GameIcon name="spell" size={18} />} title="Spell words">
          <li>
            <strong>Five letters make a word:</strong> any five that spell a dictionary word, in any mix of
            lowercase and UPPERCASE.{" "}
            {ladder ? (
              <>
                Claim it and it’s yours alone: from {amount(g.tierClaimFee("Common"))} for a Common word, and rarer words
                cost more. Each word has one owner.
              </>
            ) : (
              <>Claim it for {amount(g.tierClaimFee("Common"))} and it’s yours alone. Each word has one owner.</>
            )}
          </li>
          {ladder && (
            <li>
              <strong>The claim fee follows the word’s rarity:</strong>{" "}
              {TIERS.map((t, i) => `${i > 0 ? " · " : ""}${t.name} ${fmtWord(g.tierClaimFee(t.name))}`).join("")} $WORD. A
              rarer word also earns more once it’s all UPPERCASE.
            </li>
          )}
          <li>Some words are held back in sets that unlock later, and aren’t listed until then. The Dictionary shows which sets are coming.</li>
          <li>A collab set is five words made with a partner, on their own style of card. They count as Legendary{ladder ? ", so claiming one costs the Legendary fee" : ""}.</li>
        </Step>

        <Step n={4} icon={<GameIcon name="wake" size={18} />} title="Wake them every day">
          <li>
            <strong>Stake your words and wake each one once a day.</strong> The first word you wake each day is
            free, for your whole profile, once it has a linked account or a Coinbase-verified wallet; after that, waking a word costs {price("snack")}. A word you haven’t
            woken for {days(peckishAfterDays)} gets sleepy and earns half. After {days(hungryAfterDays)} it’s
            asleep: it sits out the jackpot and earns no $WORD until you wake it. Your mail, the mailbox at the
            top, lists the words that need waking, with your other mail and anything else waiting for you.
          </li>
          <li>
            <strong>Every word that is staked and awake is in the running for the daily jackpot.</strong> Each day
            one secret word is drawn. If you hold it, staked and awake, the pot is yours.
          </li>
          <li>
            <strong>All-UPPERCASE words earn $WORD</strong> every day, while they’re staked and awake. It’s paid
            each day, straight to the wallet that holds the word: nothing to claim. Tap the line under your words
            on Today to see what each one has earned.
          </li>
          <li>Each week, staked words that match the week’s theme also share the bounty.</li>
          <li>
            <strong>Sell a word</strong> from its card, for $WORD you choose. You get 90%; 10% goes to the
            Rewards Pool. The form shows about what the word costs to make.
          </li>
          {(emailEnabled || telegramEnabled) && (
            <li>
              <strong>Want a nudge?</strong> {emailEnabled && telegramEnabled ? "Add your email or link Telegram" : emailEnabled ? "Add your email" : "Link Telegram"} in
              your profile, and the game tells you before a word falls asleep.
            </li>
          )}
        </Step>
      </div>

      <Button full size="lg" variant="primary" className="mt-5" onClick={g.closeSheet}>
        Got it
      </Button>
      <div className="mt-3 flex items-center justify-center gap-4 text-xs font-medium text-ink/70">
        <button
          onClick={() => {
            g.closeSheet();
            replay();
          }}
          className="underline"
        >
          Replay the intro
        </button>
        <span aria-hidden>·</span>
        <button onClick={() => void openUrl(`${DOCS_URL}/faq`)} className="underline">
          All questions (docs) ↗
        </button>
      </div>
    </Sheet>
  );
}

function Step({ n, icon, title, children }: { n: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="cel-sm rounded-2xl bg-card p-3.5">
      <h3 className="mb-2 flex items-center gap-2 font-display text-base font-extrabold">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-gold text-sm">
          {n}
        </span>
        <span className="text-ink/70" aria-hidden>
          {icon}
        </span>
        {title}
      </h3>
      <ul className="ml-1 list-disc space-y-1.5 pl-4 text-sm leading-snug text-ink/70 marker:text-ink/40">{children}</ul>
    </section>
  );
}
