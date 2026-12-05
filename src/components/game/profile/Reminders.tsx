"use client";
/**
 * Reminders (decisions.md #68): "How to reach me", one row for each way the game reaches the
 * player (this browser, email, Telegram, Farcaster), then "What to tell me", the one list that
 * says about what for all of them. They were four boxes, with two unrelated boxes between them.
 *
 * Each row says whether it is on. Email is a switch (a setting that takes effect at once:
 * decisions.md #66, part 5) with how often under it; this browser stays a button, because turning
 * it on asks the browser's permission and can fail.
 */
import { useState } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { Button } from "../primitives";
import { Bell, BellSlash, CircleNotch, EnvelopeSimple } from "../ui/icons";
import { Switch } from "../controls";
import { useProfile } from "../useProfile";
import { useWebPush } from "../useWebPush";
import { useAddMiniApp } from "../useAddMiniApp";
import { useViewer } from "../useViewer";
import { TelegramRow } from "../TelegramRow";
import { EmailCadence, ReminderChoices } from "../ReminderChoices";
import { Note, Quiet, Row, Section } from "./parts";

export function Reminders() {
  const p = useProfile();
  return (
    <Section id="reminders" title="Reminders">
      <h4 className="mt-1 text-sm font-medium">How to reach me</h4>
      <div className="divide-y-2 divide-ink/10">
        <BrowserRow />
        {/* Keyed by wallet: switching wallets starts the row fresh, so one wallet's typed address,
            code, or error never carries into another's session (Bugbot on #139). Each key is its
            own: three siblings once shared the wallet's address as their key. */}
        {p.emailEnabled && <EmailRow key={`email:${p.address ?? "none"}`} />}
        {p.telegramEnabled && p.address && <TelegramRow key={`telegram:${p.address}`} p={p} />}
        <FarcasterRow />
      </div>
      {/* Which reminders, for every way above. With profiles on (the route is theirs) and a wallet:
          a choice is the account's. */}
      {p.enabled && p.address && (
        <>
          <h4 className="mt-3 text-sm font-medium">What to tell me</h4>
          <p className="text-xs text-ink/70">For every way above.</p>
          <ReminderChoices key={`choices:${p.address}`} p={p} />
        </>
      )}
    </Section>
  );
}

/** Notifications in this browser (useWebPush). Nothing where they can't exist: unconfigured, inside a host, no wallet. */
function BrowserRow() {
  const { state, error, errorDetail, enable, disable } = useWebPush();
  if (state === "unavailable" || state === "no-wallet") return null;
  const detail =
    state === "on"
      ? "On"
      : state === "working"
        ? "One moment…"
        : state === "needs-home-screen"
          ? "On iPhone and iPad, add Lexigotchi to your Home Screen first: tap Share, then Add to Home Screen, and open it from there."
          : state === "unsupported"
            ? "This browser can’t show notifications."
            : state === "denied"
              ? "Blocked for this site. Allow notifications in your browser’s site settings, then come back."
              : "Off";
  return (
    <Row
      icon={state === "on" ? <Bell weight="fill" size={14} className="text-teal-ink" /> : <BellSlash weight="bold" size={14} className="text-ink/40" />}
      name="This browser"
      detail={detail}
      action={
        state === "on" ? (
          <Quiet onClick={disable}>Turn off</Quiet>
        ) : state === "off" ? (
          <Button size="sm" variant="ghost" onClick={enable}>
            Turn on
          </Button>
        ) : state === "working" ? (
          <CircleNotch className="animate-spin" />
        ) : null
      }
    >
      {error && (
        <p role="alert" className="text-xs font-medium text-candy-ink">
          {error}
        </p>
      )}
      {/* The browser's own words, so a report can name the cause. */}
      {error && errorDetail && <p className="mt-1 break-words text-xs text-ink/70">What the browser said: {errorDetail}</p>}
    </Row>
  );
}

const EMAIL_ERRORS: Record<string, string> = {
  bad_email: "That doesn’t look like an email address.",
  too_many_codes: "Too many codes this hour. Try again later.",
  send_failed: "Couldn’t send the code. Try again.",
  code_expired: "That code expired. Send a new one.",
  email_taken: "Another wallet already uses that email.",
  bad_code: "Enter the 6-digit code from the email.",
  no_session: "Sign in with your wallet to change your email.",
};

/**
 * Email: add an address, confirm it with a 6-digit code, then turn reminders on or off and choose
 * how often. The address is shown only to this wallet's own session, and never to anyone else.
 */
function EmailRow() {
  const p = useProfile();
  const { openConnectModal } = useConnectModal();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"start" | "enter" | "code">("start");
  const [note, setNote] = useState<string | null>(null);
  const saved = p.profile?.email ?? null;
  const say = (r: { error: string | null; triesLeft?: number }) =>
    setNote(r.error === "wrong_code" ? `That code didn’t match. ${r.triesLeft ?? 0} ${r.triesLeft === 1 ? "try" : "tries"} left.` : r.error ? (EMAIL_ERRORS[r.error] ?? "Something went wrong. Try again.") : null);
  // Signed in, but the own view (the only one with the email) hasn't arrived: never offer
  // "Add email" to a player who may already have one (Bugbot on #139).
  const waiting = p.signedIn && !p.ownLoaded;

  return (
    <Row
      icon={<EnvelopeSimple weight="bold" size={14} />}
      name="Email"
      detail={
        waiting
          ? p.ownFailed
            ? "Couldn’t load your email settings. Close and reopen your profile to try again."
            : "Loading your email settings…"
          : saved
            ? saved.address
            : stage === "code"
              ? `We sent a 6-digit code to ${email}.`
              : "Your email is never shown to anyone."
      }
      action={
        waiting ? null : saved ? (
          <Switch aria-label="Email me reminders" checked={saved.reminders} disabled={p.busy} onChange={async (e) => say(await p.setEmailReminders(e.target.checked))} />
        ) : stage === "start" ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={p.busy || (!p.address && !openConnectModal)}
            onClick={async () => {
              // The email belongs to a wallet: with none connected, the tap opens the wallet picker first.
              if (!p.address) return openConnectModal?.();
              if (await p.ensureToken()) setStage("enter");
            }}
          >
            {p.busy ? <CircleNotch className="animate-spin" /> : "Add email"}
          </Button>
        ) : null
      }
    >
      {!waiting && saved && (
        <div className="space-y-2">
          {saved.reminders && <EmailCadence p={p} />}
          <Quiet onClick={async () => say(await p.removeEmail())} disabled={p.busy}>
            Remove this email
          </Quiet>
        </div>
      )}
      {!waiting && !saved && stage === "enter" && (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await p.sendEmailCode(email);
            say(r);
            if (!r.error) setStage("code");
          }}
        >
          <label className="block text-xs font-medium text-ink/70" htmlFor="profile-email">
            Email address
          </label>
          <div className="flex gap-2">
            <input
              id="profile-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              aria-invalid={note ? true : undefined}
              className="min-h-10 min-w-0 flex-1 rounded-xl border-2 border-ink bg-card px-3 text-base font-medium text-ink placeholder:text-ink/40 md:text-sm"
            />
            <Button size="sm" variant="teal" type="submit" disabled={p.busy}>
              {p.busy ? <CircleNotch className="animate-spin" /> : "Send code"}
            </Button>
          </div>
        </form>
      )}
      {!waiting && !saved && stage === "code" && (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await p.confirmEmail(email, code);
            say(r);
            if (!r.error) {
              setStage("start");
              setCode("");
            }
          }}
        >
          <label className="sr-only" htmlFor="profile-email-code">
            The 6-digit code
          </label>
          <div className="flex gap-2">
            <input
              id="profile-email-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              aria-invalid={note ? true : undefined}
              className="min-h-10 w-28 rounded-xl border-2 border-ink bg-card px-3 text-center font-mono text-base font-medium tracking-[0.3em] text-ink placeholder:text-ink/40 md:text-sm"
            />
            <Button size="sm" variant="teal" type="submit" disabled={p.busy || code.length !== 6}>
              {p.busy ? <CircleNotch className="animate-spin" /> : "Confirm"}
            </Button>
          </div>
          <Quiet onClick={() => setStage("enter")}>Use a different email</Quiet>
        </form>
      )}
      {note && <Note>{note}</Note>}
    </Row>
  );
}

/**
 * Farcaster notifications reach a Farcaster account that added the mini app (Neynar sends them).
 * Inside a Farcaster host the game can say whether it is added and offer to add it; on the web it
 * can't know, so it says how. When Farcaster reaches a player, this browser isn't sent the same
 * reminder (lib/notify/triggers.ts).
 */
function FarcasterRow() {
  const mini = useAddMiniApp();
  const viewer = useViewer();
  const [note, setNote] = useState<string | null>(null);
  if (viewer.environment === "loading") return null;
  return (
    <Row
      icon={
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/fc-arch-icon.png" alt="" width={14} height={12} decoding="async" className="h-3 w-auto" />
      }
      iconBg="bg-[#855DCD]"
      name="Farcaster"
      detail={
        mini.inFarcaster
          ? mini.added
            ? "On: you added Lexigotchi. It comes first, so your browser isn’t told the same thing twice."
            : "Add Lexigotchi to your Farcaster apps for notifications here."
          : "Once you add Lexigotchi in Farcaster. It comes first, so this browser isn’t told the same thing twice."
      }
      action={
        mini.inFarcaster && !mini.added ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={mini.adding}
            onClick={async () => {
              setNote(null);
              const r = await mini.add();
              if (!r.ok) setNote(r.error ?? null);
            }}
          >
            {mini.adding ? <CircleNotch className="animate-spin" /> : "Add Lexigotchi"}
          </Button>
        ) : null
      }
    >
      {note && <Note>{note}</Note>}
    </Row>
  );
}
