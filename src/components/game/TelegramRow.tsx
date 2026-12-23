"use client";
/**
 * The Telegram row of the profile's "How to reach me" (decisions.md #68): link a Telegram account
 * to the profile, so the reminders the player keeps on under "What to tell me" come as a message
 * from the game's bot (lib/notify/telegram.ts).
 *
 * Linking takes two taps, on purpose:
 *   1. "Link Telegram" asks the server for a link that carries a single-use code (the profile's
 *      session makes it: `/api/profile/telegram`). It may need the wallet's sign-in first.
 *   2. "Open Telegram" opens that link. It is its own tap because a browser only lets a page open
 *      another app or tab from the tap itself, and step 1 has to wait for the server.
 * In Telegram the player presses Start, and the bot links whoever does (lib/telegramLink). The card
 * then asks the server every few seconds until the link shows, and stops when the link has
 * expired: "Link Telegram" comes back, for a fresh one.
 *
 * Once linked, "Tag me on leaderboards and bot posts" (decisions.md #91, #116): on unless the player
 * turns it off, the bot tags them wherever it names them in the game's Telegram group (a /leaderboard
 * they're in the top 10 of, the post when they make a Mythic word, and any post the bot adds later
 * under lib/telegramTags), which shows that group which Telegram account plays this profile. Off, it
 * shows their game name. A choice that couldn't be read hides the switch rather than show it on or off.
 *
 * The row is rendered only where linking works (useProfile `telegramEnabled`).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { countStep } from "@/lib/analytics";
import { TELEGRAM_GROUP_URL } from "@/lib/site";
import { Button } from "./primitives";
import { Switch } from "./controls";
import { TelegramLogo } from "./ui/icons";
import { useOpenUrl } from "./useShare";
import { Note, Quiet, Row } from "./profile/parts";

const SESSION_HEADER = "x-lexigotchi-session";
const ERRORS: Record<string, string> = {
  no_session: "Sign in with your wallet to link Telegram.",
  not_configured: "Telegram reminders aren’t switched on yet. Try again soon.",
  rate_limited: "Too many tries at once. Try again in a minute.",
};
const FAILED = "Couldn’t do that. Try again.";
const EXPIRED = "That link has expired. Tap Link Telegram for a new one.";
/** How long a link is taken to work when the server didn't say (it says: lib/db/telegramLinks). */
const LINK_LIFE_MS = 15 * 60_000;

/** How often the card asks whether the link has arrived, while the player is over in Telegram. */
const WAIT_POLL_MS = 3_000;

export interface TelegramRowProfile {
  address: string | null;
  sessionToken: string | null;
  ensureToken: () => Promise<string | null>;
}

interface Linked {
  name: string;
  /** May the bot tag them on leaderboards; null (or absent, from an older server) when unknown. */
  tagged?: boolean | null;
}

export function TelegramRow({ p }: { p: TelegramRowProfile }) {
  const qc = useQueryClient();
  const openUrl = useOpenUrl();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The link to open, once the server has made one, and when it stops working: the player is on their way to Telegram. */
  const [link, setLink] = useState<{ url: string; expiresAt: number } | null>(null);
  // A link works for a quarter of an hour. Past that, the card stops asking and offers a fresh one.
  useEffect(() => {
    if (!link) return;
    const left = link.expiresAt - Date.now();
    const timer = setTimeout(() => {
      setLink(null);
      setNote(EXPIRED);
    }, Math.max(0, left));
    return () => clearTimeout(timer);
  }, [link]);
  const key = ["telegramLink", p.address, p.sessionToken];
  const q = useQuery({
    queryKey: key,
    enabled: Boolean(p.address && p.sessionToken),
    staleTime: 60_000,
    // While a link is out, ask until it lands.
    refetchInterval: (query) => (link && !query.state.data ? WAIT_POLL_MS : false),
    queryFn: async (): Promise<Linked | null> => {
      const r = await fetch("/api/profile/telegram", { headers: { [SESSION_HEADER]: p.sessionToken! } });
      const d = (await r.json().catch(() => null)) as { ok?: boolean; linked?: Linked | null } | null;
      if (!d?.ok) throw new Error("telegram link unavailable");
      return d.linked ?? null;
    },
  });
  const linked = q.data ?? null;
  // Linked: the link did its job. Forget it, or its expiry would fire later and say "expired"
  // under "Linked to …" (Bugbot on #269).
  useEffect(() => {
    if (linked) setLink(null);
  }, [linked]);
  // A link was just made: ask afresh, before the player can reach Telegram, so a kept "not linked" from
  // an earlier look isn't the last word before the link lands (Bugbot on #665).
  const { refetch } = q;
  useEffect(() => {
    if (link && p.sessionToken) void refetch({ cancelRefetch: false });
  }, [link, p.sessionToken, refetch]);
  // Counted only for a link made here, after the server had said "not linked" for this wallet while the
  // row was up: an older link that is read late, or a kept answer, was not just turned on (Bugbot on #665).
  const unlinked = useRef<string | null>(null);
  useEffect(() => {
    if (q.data === null && q.isFetchedAfterMount) unlinked.current = p.address;
    if (!linked || !link || unlinked.current !== p.address) return;
    unlinked.current = null;
    countStep("remindersOn", { by: "telegram" });
  }, [q.data, q.isFetchedAfterMount, linked, link, p.address]);

  /** One call to the profile's Telegram route, with the session (asking for the sign-in if there is none). */
  const call = async (
    method: "POST" | "PUT" | "DELETE",
    body?: unknown,
  ): Promise<{ url?: string; expiresAt?: string; linked?: Linked | null; error?: string; token?: string }> => {
    const token = await p.ensureToken();
    if (!token) return { error: "no_session" };
    try {
      const headers: Record<string, string> = { [SESSION_HEADER]: token };
      if (body !== undefined) headers["content-type"] = "application/json";
      const r = await fetch("/api/profile/telegram", { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const d = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; url?: string; expiresAt?: string; linked?: Linked | null } | null;
      return d?.ok ? { url: d.url, expiresAt: d.expiresAt, linked: d.linked, token } : { error: d?.error ?? "failed" };
    } catch {
      return { error: "failed" };
    }
  };

  const start = async () => {
    setNote(null);
    setBusy(true);
    const r = await call("POST");
    setBusy(false);
    const until = r.expiresAt ? Date.parse(r.expiresAt) : NaN;
    if (r.url) setLink({ url: r.url, expiresAt: Number.isFinite(until) ? until : Date.now() + LINK_LIFE_MS });
    else setNote(ERRORS[r.error ?? ""] ?? FAILED);
  };
  const unlink = async () => {
    setNote(null);
    setBusy(true);
    const r = await call("DELETE");
    setBusy(false);
    if (r.error) return void setNote(ERRORS[r.error] ?? FAILED);
    setLink(null);
    qc.setQueryData(["telegramLink", p.address, r.token], null);
  };
  const setTagged = async (on: boolean) => {
    setNote(null);
    setBusy(true);
    const r = await call("PUT", { tagged: on });
    setBusy(false);
    if (r.error) return void setNote(ERRORS[r.error] ?? FAILED);
    if (r.linked !== undefined) qc.setQueryData(["telegramLink", p.address, r.token], r.linked);
  };

  return (
    <Row
      icon={<TelegramLogo weight="bold" size={14} />}
      name="Telegram"
      detail={
        linked ? (
          <>
            Linked to <span>{linked.name}</span>
          </>
        ) : link ? (
          "Press Start in Telegram, then come back here."
        ) : (
          "A message from the Lexigotchi bot"
        )
      }
      action={
        linked ? (
          <Quiet onClick={() => void unlink()} disabled={busy}>
            Unlink
          </Quiet>
        ) : link ? (
          // Its own tap: a browser opens another app or tab only from the tap itself.
          <Button size="sm" onClick={() => void openUrl(link.url)}>
            Open Telegram
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={start} disabled={busy || !p.address}>
            {busy ? "One moment…" : "Link Telegram"}
          </Button>
        )
      }
    >
      {link && !linked && <p className="text-xs text-ink/70">The link works once, for 15 minutes.</p>}
      {linked && typeof linked.tagged === "boolean" && (
        <div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <Switch checked={linked.tagged} disabled={busy} onChange={(e) => void setTagged(e.target.checked)} />
            <span>Tag me on leaderboards and bot posts</span>
          </label>
          <p className="mt-1 text-xs text-ink/70">
            When the bot names you in{" "}
            {TELEGRAM_GROUP_URL ? (
              <button
                type="button"
                onClick={() => void openUrl(TELEGRAM_GROUP_URL)}
                className="font-medium text-ink underline hover:text-teal-ink"
              >
                the game’s Telegram group ↗
              </button>
            ) : (
              "the game’s Telegram group"
            )}
            , it tags you there: on a /leaderboard you’re in the top 10 of, or when you make a Mythic word. The group
            then sees which Telegram account is yours. Off, it shows your game name.
          </p>
        </div>
      )}
      {TELEGRAM_GROUP_URL && !q.isLoading && (!linked || typeof linked.tagged !== "boolean") && (
        <p className="text-xs text-ink/70">
          Players’ chat:{" "}
          <button
            type="button"
            onClick={() => void openUrl(TELEGRAM_GROUP_URL)}
            className="font-medium text-ink underline hover:text-teal-ink"
          >
            Join the Lexigotchi Telegram group ↗
          </button>
        </p>
      )}
      {note && <Note>{note}</Note>}
    </Row>
  );
}
