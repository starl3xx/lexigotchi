/**
 * The Privacy Policy (decisions.md #96; the owner, 2026-12-01).
 *
 * Written against the code, not from a template, under walletlink's two rules (lib/legal.ts says
 * them). Every period here is imported from the code that enforces it: the short-lived codes from
 * their own modules and `db/cleanup.ts` (the daily cleanup was built FIRST so this page could name
 * a period, the owner's "cleanup first"), the session from `profile/session.ts`. Where nothing
 * deletes a thing on a schedule, the page says "until you ask us", never a period.
 *
 * Processors are named. Three that a reader would not guess are named on purpose: Neynar's analytics
 * inside Farcaster and Base App (Amplitude, `analyticsEnabled` in MiniAppHost; the owner chose to
 * keep it and say so), the blockchain node providers every wallet read goes through, and TelemetryDeck,
 * which counts visits (`lib/analytics.ts` lists every field it is sent; decisions.md #140).
 *
 * A change to what is stored, how long, or who receives it changes this page in the same PR
 * (.claude/rules/legal.md).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LINK, Lead, List, Mail, Section, Table } from "@/components/legal/LegalPage";
import { CODE_ROW_MAX_HOURS } from "@/lib/db/cleanup";
import { MAX_ACCOUNT_WALLETS, LINK_CODE_TTL_MS } from "@/lib/db/walletLinks";
import { TELEGRAM_CODE_TTL_MS } from "@/lib/db/telegramLinks";
import { CODE_TTL_MS } from "@/lib/notify/email";
import { WAITLIST_CONFIRM_TTL_MS } from "@/lib/waitlist";
import { X_STATE_TTL_MS } from "@/lib/profile/x";
import { X_MIN_AGE_DAYS } from "@/lib/profile/rules";
import { SESSION_TTL_S } from "@/lib/profile/session";
import { NOTE_DAYS } from "@/lib/inbox/notes";
import { WISH_LIMIT } from "@/lib/wishlist";
import { HELP_EMAIL, LEGAL_ENTITY, LEGAL_STATE, MIN_AGE, PRIVACY_UPDATED, RATE_LIMIT_COUNTER_MINUTES, REQUEST_DAYS } from "@/lib/legal";
import { SNACK_HOLD_DAYS } from "@/lib/onchain/snackIdentity";
import { GAS_DRIP_HOLD_DAYS } from "@/lib/onchain/gasDripHold";
import { SITE_CARD_IMAGE } from "@/lib/site";

const TITLE = "Privacy Policy";
const DESCRIPTION = "What Lexigotchi keeps about you, why, who else sees it, and for how long.";

export const metadata: Metadata = {
  title: `${TITLE} · Lexigotchi`,
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  openGraph: { title: `${TITLE} · Lexigotchi`, description: DESCRIPTION, url: "/privacy", siteName: "Lexigotchi", images: [SITE_CARD_IMAGE] },
};

const minutes = (ms: number) => `${Math.round(ms / 60_000)} minutes`;
const SESSION_DAYS = Math.round(SESSION_TTL_S / 86_400);
const CODE_DAYS = CODE_ROW_MAX_HOURS / 24;
const WAITLIST_HOURS = Math.round(WAITLIST_CONFIRM_TTL_MS / 3_600_000);
const spelled = (n: number) => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);

export default function PrivacyPage() {
  return (
    <LegalPage
      title={TITLE}
      updated={PRIVACY_UPDATED}
      intro={
        <>
          <p>
            Lexigotchi is a word-pet game on Base. Your wallet is your account, so most of what the game knows about you is already
            public on the chain. This page says what else we keep, why, who else sees it, and how long we keep it.
          </p>
          <p>
            We do not sell your data, we show no advertising, and nothing here follows you to other sites. Our{" "}
            <Link href="/terms" className={LINK}>
              Terms of Service
            </Link>{" "}
            say what you agree to when you play.
          </p>
        </>
      }
    >
      <Section id="onchain" title="What is public because it is onchain">
        <p>
          Your letters, your words, what you stake, what you pay, what you sell and buy on the Market, and what your words earn are
          transactions on Base. Anyone can read them, with your wallet address, for good. Nobody, us included, can delete or change
          them. The game reads this public record to run: to show your collection, to pay your words, and to work out the jackpot.
        </p>
      </Section>

      <Section id="collect" title="What we keep, and why">
        <p>
          <Lead>Your wallet.</Lead>
          Your wallet address is your account. You can link up to {MAX_ACCOUNT_WALLETS} wallets into one profile, by signing with each
          one, and choose one as your game wallet. We keep which wallets are linked, when, and how (by your signature, or because your
          Farcaster account verifies both). We record the first and the last day a wallet opened the game, on how many days, and
          whether it came from the web or from Farcaster, so we can count players.
        </p>
        <p>
          <Lead>Signing in.</Lead>
          To change your profile you sign a message with your wallet, which opens a session on that device for {SESSION_DAYS} days. The
          session is a signed token your browser holds. We keep no list of sessions.
        </p>
        <p>
          <Lead>Farcaster.</Lead>
          If you play inside Farcaster or Base App, or sign in with Farcaster on the web, we keep your Farcaster ID (FID), when you added
          the app, and the notification token Farcaster gives us so we can send you reminders. We look up Farcaster names and pictures
          for the wallets the game shows, and we may check that a post you shared exists.
        </p>
        <p>
          <Lead>X.</Lead>
          If you link an X account, we keep its numeric ID, username, display name, picture, the date the account was made, and the
          date you linked it. We read these once, when you link, and throw away X’s access token. We need the account’s age because a
          free daily letter needs an X account more than {X_MIN_AGE_DAYS} days old.
        </p>
        <p>
          <Lead>Email.</Lead>
          An email address is optional. If you add one in your profile, we send a {spelled(6)}-digit code to confirm it. We keep the code only as a
          scrambled value (a keyed hash), with the address it went to. The code works for {minutes(CODE_TTL_MS)}, and its record is
          deleted within {spelled(CODE_DAYS)} days of expiring. A confirmed profile address is used for the reminders you choose (including
          occasional re-engagement notes when words stay asleep or letters are waiting) and, if you choose it, a weekly email. On the homepage
          you can also sign up for collab drop alerts without a wallet: we send a confirmation link valid for {WAITLIST_HOURS} hours and do not
          store your email until you confirm it, and unsubscribing deletes it right away. Every email has a one-click unsubscribe.
        </p>
        <p>
          <Lead>Telegram.</Lead>
          If you link Telegram, we keep your Telegram ID and your name as it was when you linked, so the Lexigotchi bot can send your
          reminders as a private message. If you report a bug with the bot’s <code>/bug</code> command, we keep what you wrote, your
          Telegram name and ID, where you wrote it, and a reference to any screenshot you attached, so we can tell you when it is fixed.
          The bot is an administrator of the players’ Telegram group, so Telegram sends it every message there. It acts only on people joining
          and on commands, and of the group’s messages it keeps only the bug reports sent to it.
        </p>
        <p>
          <Lead>Browser reminders.</Lead>
          If you turn on reminders in a browser, we keep the address your browser’s push service gave us and its keys, with your wallet
          (and your FID, if you were signed in with Farcaster).
        </p>
        <p>
          <Lead>Your choices in the game.</Lead>
          Which reminders you want, the card face you picked for each word, which words are in a plastic case, your wishlist (up to{" "}
          {WISH_LIMIT} words, never shown to anyone else), the card faces you own or were given, what you bought in the Shop, your
          unlocked Wordmarks and which one you pinned beside your name, your daily wake streak, which linked social accounts you choose
          to display on your public player card, whether another profile’s invite link brought your wallet to the game (noted when you
          connect and verified when you sign in, used to credit the Town Crier Wordmark and measure invites, never shown publicly), and whether your free letters and free pack were taken. A free letter is once per
          profile, so that record also holds the key it was claimed under: your FID, your X account’s ID, or a wallet address.
        </p>
        <p>
          <Lead>The Market.</Lead>
          When you list a word or letters, we keep the order you signed, so other players can buy from it. We also keep a copy of the
          Market’s sales, which the chain already shows.
        </p>
        <p>
          <Lead>Earnings and the mailbox.</Lead>
          For each day your words earn, we keep the record that proves your share: the word, the wallet it pays, the amount, and its
          proof. The game’s mailbox keeps notes about your things (a sale, a payout, a win). Both hold only facts the chain already
          shows, and anyone who knows your wallet address can read them.
        </p>
        <p>
          <Lead>Visits.</Lead>
          We count visits to the landing page, the game, and shared word pages, so we can see whether people find the game and where they
          get stuck. For each visit we count the kind of page, the site and the campaign that sent you, your browser’s language, and
          whether you are on the web or in Farcaster. In the game we also count these steps: opening the list of wallets, connecting a
          wallet (and whether this browser has connected it before), starting a pack, getting one, signing in with Farcaster, linking X,
          spelling a word (and whether it was your first), staking one (and whether you had others staked), and turning on reminders (and which kind). A count never includes your wallet
          address, your Farcaster ID, your name, or your email. TelemetryDeck keeps the counts for us.
        </p>
        <p>
          <Lead>Technical data.</Lead>
          We use your IP address only to limit how often one connection can call the game, as a counter that expires within{" "}
          {RATE_LIMIT_COUNTER_MINUTES} minutes. We do not store it in our database. Our host keeps its own request logs for a limited
          time, and these can include a wallet address that is part of a web address. Messages our code writes to those logs shorten
          wallet addresses in most places, but not in all of them.
        </p>
      </Section>

      <Section id="public" title="What other players can see">
        <p>The game is played in the open. Other players, and anyone else, can see:</p>
        <List>
          <li>
            your profile: your linked X account (its username, name, picture, ID, and the dates it was made and linked) or your Farcaster
            name and picture, your pinned Wordmark and unlocked Wordmarks, every wallet linked to your profile, and whichever linked
            social links (X, Farcaster, or Telegram) you choose to show on your public player card (Telegram starts off). Never your
            email address;
          </li>
          <li>which words and letters each wallet holds, the leaderboards, jackpot wins, and what your words have earned;</li>
          <li>“Found by” your name, and how long you have held the word, on a word card’s back;</li>
          <li>
            in the players’ Telegram group: the bot greets new members by name, names a player who makes a Mythic word or wins the
            jackpot, answers <code>/word</code> with the word’s holder, and tags a linked player in <code>/leaderboard</code> and in its
            post about a Mythic word they made, unless they turned that off in their profile;
          </li>
          <li>
            what the game can look up from a wallet address alone, for anyone who knows the address: the card face picked for each word,
            which words are in a case, the card faces and Shop items its profile owns, its achievements, whether it is a verified
            wallet, whether it took today’s free letter, its balances, what its words earned, and its notes in the mailbox;
          </li>
          <li>anything you post yourself, such as a share on X or Farcaster.</li>
        </List>
      </Section>

      <Section id="processors" title="Who else sees it">
        <p>
          We use other companies to run the game. Each one gets only what its job needs, and its own terms and privacy policy cover what
          it does with it.
        </p>
        <List>
          <li>
            <Lead>Vercel</Lead>hosts the website and the game, runs its scheduled jobs, and keeps request logs.
          </li>
          <li>
            <Lead>Neon</Lead>hosts our database.
          </li>
          <li>
            <Lead>Upstash</Lead>holds the short-lived counters that limit how often a connection, a wallet, or an account can call the game,
            and, for {spelled(SNACK_HOLD_DAYS)} days, which profile woke a word for free that day under which linked account. On the
            test network it also holds, for {spelled(GAS_DRIP_HOLD_DAYS)} days, which Farcaster accounts and wallets the game sent test ETH for gas.
          </li>
          <li>
            <Lead>Neynar</Lead>looks up Farcaster accounts for wallets and FIDs, delivers Farcaster notifications, and keeps the
            notification tokens Farcaster sends when you add the app. Inside Farcaster and Base App, Neynar’s analytics also record your
            FID, your Farcaster username, and events such as opening or adding the app and turning notifications on or off, in Neynar’s
            account with Amplitude.
          </li>
          <li>
            <Lead>TelemetryDeck</Lead>counts visits. Your browser sends it the counts directly, so it sees your IP address and which
            browser and device you use. It says it never stores the IP address: it mixes it with your browser’s details into a scrambled
            code that changes every day, so it can tell two visitors apart on one day and cannot follow you to the next.
          </li>
          <li>
            <Lead>Farcaster</Lead>checks your Farcaster sign-in.
          </li>
          <li>
            <Lead>X</Lead>checks the account you link.
          </li>
          <li>
            <Lead>Resend</Lead>sends our emails, so it receives your address and each email’s contents.
          </li>
          <li>
            <Lead>Your browser’s push service</Lead>(from Google, Apple, Mozilla, or Microsoft, depending on your browser) delivers browser
            reminders. The contents are encrypted for your browser.
          </li>
          <li>
            <Lead>Telegram</Lead>carries the bot’s messages.
          </li>
          <li>
            <Lead>Blockchain node providers</Lead>answer the game’s reads of Base and send your transactions. Your browser talks to them
            directly, so they see your IP address and your wallet address.
          </li>
          <li>
            <Lead>Coinbase</Lead>pays the network fee for some of your transactions (its paymaster sees the wallet and the transaction),
            runs Coinbase Wallet and Base Account if you use them, and receives your wallet address and IP address when you open Coinbase
            Onramp to add ETH or USDC on Base.
          </li>
          <li>
            <Lead>WalletConnect</Lead>connects your wallet if you choose it.
          </li>
          <li>
            <Lead>KyberSwap</Lead>finds the route for a swap to or from $WORD, so it receives your wallet address.
          </li>
          <li>
            <Lead>EAS Scan</Lead>receives wallet addresses, so we can look up public attestations about them.
          </li>
          <li>
            <Lead>Mintlify</Lead>hosts the player docs at lexigotchi.fun/docs.
          </li>
          <li>
            <Lead>ImprovMX</Lead>forwards the email you send to {HELP_EMAIL} to our inbox, and <Lead>Google</Lead>(Gmail) hosts that
            inbox, so they hold your email and our replies.
          </li>
          <li>
            <Lead>Farcaster’s and X’s picture hosts</Lead>serve profile pictures straight to your browser, so they see your IP address.
          </li>
        </List>
        <p>
          The people at {LEGAL_ENTITY} who run the game can see players in an operator console: wallets, names and pictures, FIDs, X
          usernames, whether an email is confirmed (never the address), whether Telegram is linked, when a wallet was last seen, which
          invite link brought a wallet, and reminder choices.
        </p>
        <p>
          We hand over data when the law requires it, and we would tell you unless we are forbidden to. If the business is ever sold,
          what we keep goes with it, under this policy.
        </p>
      </Section>

      <Section id="basis" title="Why we may use it">
        <p>
          We use your wallet, your profile, your choices in the game, and your Market orders because you asked to play, and the game
          cannot work without them. We use your email, your browser reminders, and your Telegram link because you turned them on, and
          you can turn each one off at any time. We count visits, and keep rate-limit counters and bug reports, because we have a legitimate
          interest in keeping the game working and fair. We keep the free-letter records and the earnings records because they are how
          the game keeps its promises: one free letter per person, and every share paid to the right wallet.
        </p>
      </Section>

      <Section id="retention" title="How long we keep it">
        <p>
          A cleanup job runs once a day. If a run fails, the next day’s run deletes what it missed, so a period can run a day over.
          Things with no period below are kept until you remove them in the game or ask us to delete
          them, and the table says so.
        </p>
        <Table
          head={["What", "Kept for"]}
          rows={[
            ["Email confirmation codes", `Usable for ${minutes(CODE_TTL_MS)}. The code and the address it went to are deleted within ${spelled(CODE_DAYS)} days of expiring`],
            [
              "Link codes (X, another wallet, Telegram)",
              `Usable for ${minutes(X_STATE_TTL_MS)} (X), ${minutes(LINK_CODE_TTL_MS)} (another wallet), or ${minutes(TELEGRAM_CODE_TTL_MS)} (Telegram). Deleted within ${spelled(CODE_DAYS)} days of expiring`,
            ],
            ["Sign-in sessions", `${SESSION_DAYS} days, on your device only`],
            ["Rate-limit counters", `Up to ${RATE_LIMIT_COUNTER_MINUTES} minutes`],
            ["Which profile woke a word for free each day, and under which linked account", `${SNACK_HOLD_DAYS} days`],
            ["Which Farcaster accounts and wallets got test ETH for gas (test network only)", `${GAS_DRIP_HOLD_DAYS} days`],
            ["Your profile, linked accounts, and linked wallets", "Until you unlink or remove them, or ask us to delete them"],
            ["Your email address", "Until you remove it or ask us to delete it. Unsubscribing stops the emails but keeps the address until then"],
            ["Collab drop waitlist email", `Not stored until confirmed (confirmation link works for ${WAITLIST_HOURS} hours). Deleted as soon as you unsubscribe or ask us to delete it`],
            ["Invite records (referrals)", "Until you ask us to delete them"],
            ["Browser reminder subscriptions", "Until you turn reminders off in that browser, or its push service tells us it is gone"],
            ["Your Telegram link", "Until you unlink it, send the bot /unlink, or block the bot"],
            ["Your choices in the game, picks, Wordmarks, and wishlist", "Until you change them or ask us to delete them"],
            ["The days your wallet opened the game", "Until you ask us to delete them"],
            ["Visit counts at TelemetryDeck", "Under TelemetryDeck’s own terms. They name nobody, so we cannot find yours to delete them"],
            ["Bug reports", "Until you ask us to delete them"],
            [`Email you send to ${HELP_EMAIL}`, "Until you ask us to delete it, unless the law needs us to keep it"],
            ["Market orders", "Until the order is sold, cancelled, or expired"],
            ["Mailbox notes", `Shown for ${NOTE_DAYS} days, and kept. They hold only public facts`],
            ["Free-letter records", "As long as the game runs, even after a deletion request: they are how one free letter per person is kept"],
            ["Earnings records", "As long as the game runs: they prove each payout and cannot be made again"],
            ["Anything onchain", "For good. Nobody can delete it"],
          ]}
        />
        <p>Our host keeps request logs, and our database host keeps recovery copies, each for a limited time under its own terms.</p>
      </Section>

      <Section id="storage" title="Cookies and what your browser keeps">
        <p>
          Lexigotchi sets no cookies, in the game or in the docs. Your session travels with each request instead. Your browser keeps some things for the game in its
          own storage: your session, your unopened mail, which mailbox notes and Wordmark unlock notices you have seen, your card face
          picks and wishlist (so they work before you sign in), your settings (theme, sound, the sidebar), a note of the last day it
          told us your wallet visited, and, until you close the tab, that you saw the homepage and any invite code from the link that brought you.
          Your wallet software (RainbowKit, WalletConnect, Coinbase, Farcaster) keeps its own data in the same storage, and may set its own cookies when you use it. Clearing your
          browser’s storage for this site clears all of it: you sign in again, and your letters and words are still yours.
        </p>
      </Section>

      <Section id="rights" title="Your choices and your rights">
        <p>
          In your profile you can unlink X, Telegram, and other wallets, remove your email, turn off each kind of reminder, and turn off
          browser reminders. Wherever you live, you can also ask us for a copy of what we keep about you, ask us to correct it, ask us to
          delete it, or ask us to stop using it. Write to <Mail /> from the address you want us to answer. We answer within{" "}
          {REQUEST_DAYS} days, and we do not charge.
        </p>
        <p>
          To act on a request about a wallet, we need to know it is yours, so we may ask you to sign a message with it. Some things we
          cannot delete: anything onchain, the free-letter records, and the earnings records, for the reasons above. If you are in the
          UK or the EU and we have not resolved something, you can complain to your data protection authority.
        </p>
        <p>
          If you live in a US state with a privacy law (California, for one): we do not sell your personal information, and we do not
          share it for targeted advertising.
        </p>
      </Section>

      <Section id="security" title="How it is protected">
        <p>
          Everything travels over HTTPS. Email codes are kept only as a keyed hash, sessions are signed so they cannot be forged, and we
          keep no X or Telegram passwords or access tokens. Your email address is never shown to other players or in our console. No
          system is perfect: if something goes wrong that affects you, we will tell you, and we will tell the authorities where the law
          requires it.
        </p>
      </Section>

      <Section id="where" title="Where it is kept">
        <p>
          {LEGAL_ENTITY} is in the United States, and so are most of the companies above. If you play from another country, your data
          may be moved to, and processed in, the United States and the other countries where those companies operate.
        </p>
      </Section>

      <Section id="children" title="Children">
        <p>
          Lexigotchi is for people aged {MIN_AGE} or over. We do not knowingly keep data about anyone younger. If you think we do, write
          to <Mail /> and we will delete it.
        </p>
      </Section>

      <Section id="changes" title="Changes">
        <p>
          When this policy changes, the date at the top changes with it. Before a change that matters to data we already keep takes
          effect, we will post a note in the game’s mailbox.
        </p>
      </Section>

      <Section id="contact" title="Contact">
        <p>
          <Mail />, for a question, a request, or a complaint. It reaches a person. Lexigotchi is operated by {LEGAL_ENTITY}, a limited
          liability company organized in {LEGAL_STATE}.
        </p>
      </Section>
    </LegalPage>
  );
}
