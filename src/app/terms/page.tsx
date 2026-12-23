/**
 * The Terms of Service (decisions.md #96; the owner, 2026-12-01).
 *
 * Written against the code and the contracts, under walletlink's rules (lib/legal.ts). Every price,
 * split, odd, and period is imported from `params.ts` and the modules that enforce it; the few that
 * live only in a contract are in `lib/legal.ts`, read back out of the Solidity by
 * `tests/legal-pages.test.ts`.
 *
 * The owner's answers, kept here because each one shaped a section:
 * - **The owner key's powers are listed plainly**, the dangerous ones included. Writing this list
 *   found two worse ones, and the owner closed them (decisions.md #95): the payers
 *   are set once and can't be the owner, the letter roles lock, the forge is named once, and the
 *   keeper's epochs are capped (a day's 1%, a week's bounty). What is left is listed. A disclosed power
 *   is not a broken promise.
 * - **The jackpot's seed is disclosed, and the team is not barred** ("disclose only"): Starl3xx
 *   Labs holds the seed, so it can know future answers, and its people may play.
 * - **A jackpot rules section, a sanctions clause, and a your-own-law clause.** The game screens no
 *   age, place, or sanctions list, so each is the player's own promise, never a check we claim.
 * - **One set of Terms for the test game and the real one**: the beta section shows only while
 *   `isRealEconomy()` is false, so it goes away by itself in the mainnet deploy.
 * - **$WORD**: Starl3xx Labs launched it, runs Let's Have A Word, and holds the team's $WORD.
 *
 * Statements that a redeploy can flip read the switch where one exists (`claimLadderLive()`), and are
 * written to hold either way where none does (a Shop item is a profile record "unless the Shop says
 * it is a token").
 */
import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LINK, Lead, List, Mail, Section } from "@/components/legal/LegalPage";
import { DEFAULT_PARAMS, prestigeStageFeeUsd } from "@/lib/params";
import { CLAIM_FROM, CLAIM_TOP, FREE_DAILIES, FREE_PACK, days, usd } from "@/lib/howItWorks";
import { HOLOGRAPHIC_LEVEL } from "@/lib/ascension";
import { claimLadderLive } from "@/lib/claimFee";
import { isChainBacked, isRealEconomy } from "@/lib/onchain/gameMode";
import { NETWORK } from "@/lib/onchain/network";
import { X_MIN_AGE_DAYS } from "@/lib/profile/rules";
import { WORD_SALE_TTL_SECONDS } from "@/lib/onchain/wordSale";
import { MAX_ACCOUNT_WALLETS } from "@/lib/db/walletLinks";
import {
  BOUNTY_WEEK_DAYS,
  CLAIM_MULTIPLE_MAX,
  CLAIM_WINDOW_DAYS,
  EARNINGS_DAILY_CAP_PCT,
  DISPUTE_NOTICE_DAYS,
  LEGAL_ENTITY,
  LEGAL_STATE,
  LIABILITY_FLOOR_USD,
  MIN_AGE,
  SET_GATE_MAX_DAYS,
  SHOP_REVENUE_MAX_PCT,
  SHOP_REVENUE_PCT,
  SHOP_ROUTE_DELAY_DAYS,
  SHUTDOWN_NOTICE_DAYS,
  TERMS_NOTICE_DAYS,
  TERMS_UPDATED,
} from "@/lib/legal";
import { SITE_CARD_IMAGE } from "@/lib/site";

const TITLE = "Terms of Service";
const DESCRIPTION = "What you agree to when you play Lexigotchi: what things cost, how the jackpot works, and what the game’s owner key can do.";

export const metadata: Metadata = {
  title: `${TITLE} · Lexigotchi`,
  description: DESCRIPTION,
  alternates: { canonical: "/terms" },
  openGraph: { title: `${TITLE} · Lexigotchi`, description: DESCRIPTION, url: "/terms", siteName: "Lexigotchi", images: [SITE_CARD_IMAGE] },
};

const P = DEFAULT_PARAMS;
const SPLIT = P.splits.packMint;
const SLEEPY = P.care.peckishAfterDays;
const ASLEEP = P.care.hungryAfterDays;
const LISTING_DAYS = Math.round(WORD_SALE_TTL_SECONDS / 86_400);
const pp = (x: number) => `${Math.round(x * 100)} points`;
/** A share as a percent, exact to a hundredth: howItWorks' `pct` rounds to a whole one, which made the 2.5% royalty read 3% (Bugbot on #482). */
const pct = (x: number) => `${Number((x * 100).toFixed(2))}%`;

export default function TermsPage() {
  const beta = !isRealEconomy();
  const chain = isChainBacked();
  const ladder = claimLadderLive();
  return (
    <LegalPage
      title={TITLE}
      updated={TERMS_UPDATED}
      intro={
        <>
          <p>
            These terms cover Lexigotchi: the website at lexigotchi.fun, the game at /play (on the web, in Farcaster, and in Base App),
            the player docs, the Lexigotchi bot on Telegram, and the game’s contracts on Base. They go with the{" "}
            <Link href="/privacy" className={LINK}>
              Privacy Policy
            </Link>
            , which says what we keep about you.
          </p>
          <p>
            The short version: your letters and words are yours, in your wallet. Payments are final. The jackpot and the earnings are
            run by us, with a key we hold, and that key has real powers, which{" "}
            <a href="#owner" className={LINK}>
              we list
            </a>{" "}
            so you can decide whether to trust it. Nothing here is an investment.
          </p>
        </>
      }
    >
      <Section id="agreement" title="Who this agreement is with">
        <p>
          Lexigotchi is operated by {LEGAL_ENTITY} (“we”, “us”), a limited liability company organized in {LEGAL_STATE}. These terms
          are an agreement between us and you, the person who plays. You accept them when you connect a wallet to the game, sign in, or
          use Lexigotchi in any other way. If you do not accept them, do not play.
        </p>
        <p>
          If a consumer protection law that cannot be waived applies to you (in the EU or the UK, for example), nothing in these terms
          takes away a right it gives you.
        </p>
        <p>By playing, you confirm that:</p>
        <List>
          <li>
            you are at least {MIN_AGE}, and at least the age of majority where you live;
          </li>
          <li>
            playing, and in particular playing for the jackpot, is legal where you live. Some places restrict games with a prize that
            depends on chance, or restrict crypto assets. Checking that is your job, and you may not play where it is against the law;
          </li>
          <li>
            you are not on a US sanctions list, you are not in a country or region under comprehensive US sanctions, and you are not
            playing for anyone who is. We may refuse service to anyone we believe is.
          </li>
        </List>
      </Section>

      {beta && (
        <Section id="beta" title="The beta">
          {chain ? (
            <p>
              Lexigotchi is in a test version (a beta) on {NETWORK.name}, a test network. Test $WORD has no value, and nothing you hold
              in the test game can be sold for money. We reset the test game when we deploy new contracts: a reset takes away the
              letters, words, staked words, Market listings, Shop purchases, and earnings of the test game, and can happen with little
              notice. Things will break. When the game moves to Base itself, these terms apply to it as written, and this section goes
              away.
            </p>
          ) : (
            <p>
              Lexigotchi is running as a practice game: nothing in it is onchain, and nothing in it has value. When the game runs on
              Base, these terms apply to it as written, and this section goes away.
            </p>
          )}
        </Section>
      )}

      <Section id="game" title="The game, and what you own">
        <p>
          You collect letters, raise them from lowercase to UPPERCASE, and spell five-letter words from the game’s dictionary. Each
          letter is a token in your wallet (ERC-1155), and each word is a one-of-one token (ERC-721) that holds its five letters inside
          it until you take it apart. Only one player can hold a word at a time.
        </p>
        <p>
          You own the tokens in your wallet. While you hold a word, you may show its card (the picture we draw for it) for your own use,
          share it, and sell the word. The letter characters, the card art, the card faces, the name Lexigotchi, and its logo stay ours.
          A word in the game is a dictionary word: holding it gives you no right to the word itself, as a name, a brand, or anything else.
        </p>
        <p>
          The game’s source code is open source under the MIT license, on GitHub. That license does not cover the art, the letter
          characters, the card faces, the name, or the logo, or other people’s work in the code: its LICENSE file lists them.
        </p>
      </Section>

      <Section id="wallet" title="Your wallet">
        <p>
          You hold your wallet and its keys. We cannot see your keys, recover a lost wallet, or reverse a transaction. A transaction
          you sign is final once the chain takes it. You pay the network fee, except where the game pays it for you. Keep your wallet
          safe: anyone with its keys can do anything you can.
        </p>
        <p>
          While a word is staked, the game’s staking contract holds it for you, and only you can take it back out. You can link up to
          {MAX_ACCOUNT_WALLETS} wallets into one profile. Each wallet keeps its own letters and words, and only the connected wallet can act on its
          own.
        </p>
      </Section>

      <Section id="costs" title="What things cost">
        <p>
          The game sets its prices in US dollars and you pay in $WORD, at the rate the game shows when you pay. Some things are free:
          a pack of {FREE_PACK} letters, and a letter a day, up to {FREE_DAILIES} in all, for each profile.
        </p>
        <List>
          <li>A pack of 5 letters: {usd(P.prices.pack)}.</li>
          <li>A roll, to raise a letter to UPPERCASE: {usd(P.prices.roll)}.</li>
          <li>
            Claiming a word:{" "}
            {ladder ? `from ${CLAIM_FROM}, and more for rarer words, up to ${CLAIM_TOP} for the rarest` : `${CLAIM_FROM} for every word in the test game`}.
          </li>
          <li>
            An ascension try: {usd(prestigeStageFeeUsd(0))} for the first stage, up to {usd(prestigeStageFeeUsd(HOLOGRAPHIC_LEVEL - 1))} for
            the last, and it also burns {usd(P.prices.snack)} in $WORD.
          </li>
          <li>
            Waking a word: {usd(P.prices.snack)} in $WORD. The first word you wake each day is free, for a profile that can have free letters (below). What you pay is burned.
          </li>
          <li>Card faces and other items in the Shop: the price the Shop shows, in USDC.</li>
        </List>
        <p>
          Of each paid action except waking, {pct(SPLIT.pool)} goes to the Rewards Pool, {pct(SPLIT.jackpot)} to the jackpot,{" "}
          {pct(SPLIT.burn)} is burned, and {pct(SPLIT.treasury)} goes to the treasury, which {LEGAL_ENTITY} controls. Part of the Rewards
          Pool’s share ({pct(P.bounty.carveFraction)} of it) funds the weekly bounty. The game shows
          each cost before you pay, and the owner key can change them (see below).
        </p>
        <p>
          <Lead>No refunds.</Lead>
          Payments are final, and we do not refund them, except where the law requires it. A pack you paid for can always be opened. A roll or an ascension try that misses
          keeps its fee, and never harms your letter or word. If something you paid for went wrong because of a fault in the game, write
          to <Mail />, and we will look at it.
        </p>
      </Section>

      <Section id="chance" title="How letters, rolls, and ascension are decided">
        <p>
          A pack’s letters, and the result of each roll and ascension try, are decided by a server we run after you pay. It signs each
          result, and the contract checks the signature before it acts. Each payment has exactly one result: asking again never decides
          again. A roll starts at {pct(P.roll.baseSuccess)}, and each miss adds {pp(P.roll.pityStep)}, up to {pct(P.roll.pityCap)}. You
          are trusting our server to decide at the odds the game publishes.
        </p>
      </Section>

      <Section id="free" title="Free letters, and one profile per person">
        <p>
          Free letters, and waking the first word each day for free, need a Farcaster account, an X account more than {X_MIN_AGE_DAYS} days
          old, or a Coinbase-verified wallet. They are for one profile per person. Do not make more profiles, accounts, or wallets to get more free letters, free wakes, or first-day
          words from a set. We may refuse free things to any profile we believe does.
        </p>
      </Section>

      <Section id="jackpot" title="The jackpot">
        <p>
          <Lead>Who is in the running.</Lead>
          Every claimed word that is staked and awake. A staked word gets sleepy {days(SLEEPY)} after it was last woken, and falls asleep
          after {days(ASLEEP)}. An asleep word is out of the running until you wake it. A word’s case does not matter.
        </p>
        <p>
          <Lead>How the day’s word is chosen.</Lead>
          The order of the daily words was fixed onchain, as a chain of hashes, before the first day. Once a day, soon after 00:05 UTC,
          our keeper reveals the next word, and the contract checks it against that chain, so nobody can change a future word. The order
          comes from a secret seed that {LEGAL_ENTITY} holds. Whoever holds the seed can work out the future words, so we can. The people
          who run the game may also play.
        </p>
        <p>
          <Lead>Who wins.</Lead>
          If the day’s word is claimed, staked, and awake, the whole pot goes to the wallet that staked it, in the same transaction. If
          not, the pot carries over to the next day. A word that is held back in a set, or not yet claimed, cannot win. If our keeper
          misses a day, no word is revealed that day, and the next word waits for the next run.
        </p>
        <p>
          <Lead>The pot.</Lead>
          The pot is paid in $WORD. It comes only from the {pct(SPLIT.jackpot)} of fees above: we never add to it ourselves. Its value
          in money can change at any time.
        </p>
        <p>
          <Lead>Taxes and the law.</Lead>
          A win may be taxable income where you live, and paying any tax is your job. The jackpot is void where the law forbids it.
        </p>
      </Section>

      <Section id="earnings" title="Earnings and the bounty">
        <p>
          Each day, {pct(P.staking.dailyDistributionRate)} of the Rewards Pool is shared among the staked, awake words whose five letters
          are all UPPERCASE, weighted by each word’s rarity and ascension stage. A sleepy word earns half. Each week, the bounty shares
          its pot among the staked, awake words that fit the week’s theme.
        </p>
        <p>
          Our keeper works out each word’s share away from the chain, and pays it to the wallet that holds the word. You are trusting
          it to work out the shares as the docs describe. The contracts never let it take more than {EARNINGS_DAILY_CAP_PCT}% of the pool
          on a day. If a share cannot be paid, it stays reserved for {CLAIM_WINDOW_DAYS} days,
          after which the owner key can take it back (see below).
        </p>
        <p>
          The pool can shrink, and we promise no amount. Earnings are a part of the game: they are not interest, a dividend, or a
          return on an investment, and buying letters or words is not an investment in {LEGAL_ENTITY}. Nothing we say is financial
          advice.
        </p>
      </Section>

      <Section id="word" title="$WORD">
        <p>
          {LEGAL_ENTITY} launched $WORD for Let’s Have A Word, our other word game, and holds $WORD for both games. We may buy, sell, or
          move it. $WORD trades on markets we do not run, and its value can fall, to nothing. Swaps in the game go through other
          services (KyberSwap, Matcha, or your Farcaster wallet), under their own terms. Some places restrict crypto assets: that is
          for you to check.
        </p>
      </Section>

      <Section id="owner" title="What the owner key can do">
        <p>
          The game’s contracts have one owner: a single key that {LEGAL_ENTITY} holds. No second person has to agree to a change, and
          changes take effect at once, except that the Shop announces a change to the route it swaps its share through{" "}
          {days(SHOP_ROUTE_DELAY_DAYS)}{" "}
          ahead. The contracts cannot be upgraded in place, but we can deploy new ones and point the game at them. The owner key can:
        </p>
        <List>
          <li>
            change what every action costs, including a word’s claim fee by its rarity (from 1 to {CLAIM_MULTIPLE_MAX} times the base),
            appoint a price keeper that moves those costs with $WORD’s market and set how far it may move them, and change how a payment
            in ETH is swapped;
          </li>
          <li>
            change how fees are split between the Rewards Pool, the jackpot, the burn, and the treasury, including sending all of a fee to
            the treasury, and change the bounty’s share;
          </li>
          <li>change which contracts may pay fees in;</li>
          <li>
            name the contracts that pay out of the Rewards Pool, the jackpot, and the bounty, once, when the contracts are deployed. They
            can never be the owner key itself, and they can never be changed after;
          </li>
          <li>change the treasury’s address, and add $WORD to the Rewards Pool or the bounty (never to the jackpot);</li>
          <li>
            change which words can be claimed, hold sets of words back and release them, and limit a set’s first day (up to{" "}
            {days(SET_GATE_MAX_DAYS)}) to some players;
          </li>
          <li>
            appoint the contracts that may turn a lowercase letter into its UPPERCASE, when the contracts are deployed. Then that list is
            locked for good: a contract can be taken off it, never added;
          </li>
          <li>
            change the contract that raises the letters inside words, the one that ascends words, and the staking contract the rolls trust
            to say who holds a staked word, until it locks them, which it can do once and for good. It has not locked them yet. None of
            them can be the owner key itself, but until the lock each can be a contract the owner key deploys. In the first two places,
            such a contract could raise any word’s letters to UPPERCASE, or add ascension stages to any word past the last stage, with
            no fee and no roll, and so grow that word’s share of the earnings and the bounty. In the third, it could decide who may roll
            a staked word’s letters;
          </li>
          <li>
            name a forge that turns five lowercase letters into one, once. It can never be the owner key itself, and it can be
            switched off but never replaced. A forge acts on any holder’s lowercase letters, the letters inside a word included,
            without the holder signing: a faulty one could burn your letters, and a word whose letters were burned could no longer be
            taken apart. The Letterpress contract is that forge on Base;
          </li>
          <li>
            set the Letterpress’s schedule, press limits, fee multiple, and pause state, and open or extend a press window;
          </li>
          <li>
            appoint the server keys that decide packs, rolls, and ascension tries, and that sign free letters, free wakes, and first-day
            words, and open or close the free pack;
          </li>
          <li>
            change when a word gets sleepy and falls asleep, what waking costs, whether the first wake each day is free, and how many
            ascension stages there are and what they cost;
          </li>
          <li>start a new list of daily words, but only before the first word is revealed or after the last one;</li>
          <li>
            appoint any key as the keeper that reveals the daily word and opens each day’s earnings, its own included. The contracts
            limit the keeper: a day’s earnings can take at most {EARNINGS_DAILY_CAP_PCT}% of the Rewards Pool, and the bounty opens at
            most once every {days(BOUNTY_WEEK_DAYS)}, so a keeper could misdirect at most that;
          </li>
          <li>
            take back an earnings day’s unpaid shares after {CLAIM_WINDOW_DAYS} days, and shorten that wait for later days, even to no
            wait at all;
          </li>
          <li>
            change where the letters’ and words’ pictures and details are served from, and the royalty the tokens ask other marketplaces
            for;
          </li>
          <li>
            add, change, pause, and stop Shop items and their fees, appoint who may make them, give card faces as gifts, tune the Shop’s
            swaps within limits the contract fixes, and change{" "}
            {LEGAL_ENTITY}’s share of Shop sales (up to {SHOP_REVENUE_MAX_PCT}%) and where it goes.
          </li>
        </List>
        <p>
          The owner key cannot move a word or a letter out of your wallet, and cannot take back a word you staked. It can no longer name
          anyone to pay out of the Rewards Pool, the jackpot, or the bounty: those were named once, when the contracts were deployed. But it appoints the keeper and could
          appoint itself, and until it locks them it can change the contracts that raise and ascend words, so it could steer up to a
          day’s{" "}
          {EARNINGS_DAILY_CAP_PCT}% of the Rewards Pool and a week’s bounty to wallets or words it chose. Whoever holds the jackpot’s seed
          knows which words will win. The contracts have not been audited by an outside firm.
        </p>
      </Section>

      <Section id="market" title="The Market">
        <p>
          You can sell words and letters to other players on the Market. A listing is an order you sign, and the Seaport contract carries
          out the sale. {pct(P.market.wordSaleFee)} of each sale goes to the Rewards Pool, and the rest to the seller. A listing lasts up
          to {LISTING_DAYS} days. Sales are between players and are final. We run the board that shows listings, and we may decline to
          show one. You may also trade your letters and words elsewhere. The tokens ask other marketplaces for a {pct(P.market.royaltyRate)}{" "}
          royalty to the treasury, which those marketplaces may ignore.
        </p>
      </Section>

      <Section id="shop" title="Card faces, the Shop, and sets">
        <p>
          A card face is the picture on a word card’s front. Faces you unlock or are given, and things you buy in the Shop, are kept in
          our database with your profile, unless the Shop says an item is a token in your wallet. Of each Shop sale, {SHOP_REVENUE_PCT}%
          goes to {LEGAL_ENTITY}, and the rest is swapped to $WORD for the Rewards Pool. Shop purchases are final.
        </p>
        <p>
          Some sets of words are made with partner companies, which may pay us for them. A partner’s set says so on its cards.
        </p>
      </Section>

      <Section id="rules" title="What you may not do">
        <p>You may not:</p>
        <List>
          <li>cheat, or use a bug to take what the game does not mean you to have. Tell us about a bug instead;</li>
          <li>make more profiles, accounts, or wallets to get more free things, or to get around a limit;</li>
          <li>attack, overload, or probe the game, its contracts, or its servers, or get around a rate limit;</li>
          <li>harass, threaten, or impersonate anyone, in the game, in the players’ Telegram group, or with the bot;</li>
          <li>use the game to break any law, including sanctions and anti-money-laundering law.</li>
        </List>
        <p>
          If we believe you have, we may stop serving your wallet or profile: refuse it free things, stop showing its listings, and keep
          it out of our website and bot. This never touches what is onchain. You can appeal by writing to <Mail />.
        </p>
      </Section>

      <Section id="others" title="Other services">
        <p>
          You reach the game through services we do not run: your wallet, Base, Farcaster, Base App, X, Telegram, Coinbase,
          WalletConnect, KyberSwap, Matcha, OpenSea, and others. Their own terms apply to them, and we are not responsible for them.
        </p>
      </Section>

      <Section id="risks" title="Risks">
        <p>Play only with what you can afford to lose. In particular:</p>
        <List>
          <li>the contracts may have bugs that lose or lock tokens, and they have not been audited by an outside firm;</li>
          <li>$WORD can lose its value, and the game’s costs move with it;</li>
          <li>a network, a wallet, or a service the game depends on can fail;</li>
          <li>the law about crypto assets and prize games can change, and could stop the game where you live;</li>
          <li>
            the pictures, the card faces, your profile, the Market board, and the reminders run on our servers. If the game stops, your
            letters and words stay in your wallet, but those may stop working.
          </li>
        </List>
      </Section>

      <Section id="warranty" title="No warranty">
        <p>
          WE PROVIDE THE GAME, ITS WEBSITE, AND ITS CONTRACTS AS IS AND AS AVAILABLE. TO THE EXTENT THE LAW ALLOWS, WE MAKE NO PROMISE THAT THEY WILL BE UNINTERRUPTED,
          SECURE, OR FREE OF ERRORS, THAT ANY TOKEN WILL KEEP ANY VALUE, OR THAT THEY FIT ANY PARTICULAR PURPOSE.
        </p>
      </Section>

      <Section id="liability" title="Limits on our liability">
        <p>To the extent the law allows:</p>
        <List>
          <li>
            we are not liable for indirect, incidental, special, consequential, or punitive losses, or for lost profits, tokens, data, or
            goodwill;
          </li>
          <li>we are not liable for a loss caused by your wallet, your keys, a network, or another service;</li>
          <li>
            our total liability for all claims about Lexigotchi is limited to what you paid us in the 12 months before the claim arose, or
            ${LIABILITY_FLOOR_USD} if that is more.
          </li>
        </List>
        <p>Nothing here limits a liability that the law does not let us limit.</p>
        <p>
          If someone brings a claim against us because you broke these terms or the law, you will cover what that claim costs us,
          including reasonable legal fees.
        </p>
      </Section>

      <Section id="ending" title="Ending">
        <p>
          You can stop playing at any time. Your letters and words stay in your wallet. To have us delete what we keep about you, see the{" "}
          <Link href="/privacy#rights" className={LINK}>
            Privacy Policy
          </Link>
          .
        </p>
        <p>
          We may stop the game. If we do, we will give at least {SHUTDOWN_NOTICE_DAYS} days’ notice in the game and on our X account,
          unless the law or a security problem makes that impossible. These parts of the terms continue after they end: the risks, the
          disclaimers, the limits on liability, and the section on disputes.
        </p>
      </Section>

      <Section id="changes" title="Changes to these terms">
        <p>
          When these terms change, the date at the top changes with it. Before a change that matters takes effect, we will post a note in
          the game’s mailbox at least {TERMS_NOTICE_DAYS} days ahead, unless the law or a security problem needs it sooner. If you keep
          playing after a change takes effect, you accept the new terms.
        </p>
      </Section>

      <Section id="disputes" title="Governing law and disputes">
        <p>
          The laws of the State of {LEGAL_STATE} govern these terms, without regard to its rules on conflicts of law. Any dispute about these
          terms or Lexigotchi is heard only in the state or federal courts in {LEGAL_STATE}, and you and we both agree to their
          jurisdiction. Disputes go to court, not to arbitration.
        </p>
        <p>
          You and we each bring claims only on our own behalf, never as a plaintiff or a class member in a class or representative
          action. Before you start a formal dispute, write to <Mail /> and give us {DISPUTE_NOTICE_DAYS} days to try to resolve it. None of
          this takes away a right to bring a claim where you live that a consumer law gives you and that cannot be waived.
        </p>
      </Section>

      <Section id="rest" title="The rest">
        <p>
          These terms and the Privacy Policy are the whole agreement between you and us about Lexigotchi. If a court finds part of them
          unenforceable, the rest still applies. If we do not enforce a term at once, we have not given it up. You may not transfer this
          agreement. If the business is sold, this agreement goes with it.
        </p>
      </Section>

      <Section id="contact" title="Contact">
        <p>
          <Mail />, for a question about these terms, a bug, a report of misuse, or a dispute. It reaches a person. Lexigotchi is operated
          by {LEGAL_ENTITY}, a limited liability company organized in {LEGAL_STATE}.
        </p>
      </Section>
    </LegalPage>
  );
}
