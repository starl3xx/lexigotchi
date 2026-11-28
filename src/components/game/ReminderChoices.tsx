"use client";
/**
 * "What to tell me": the player's choice of reminders (lib/notify/kinds.ts), in their profile
 * (starl3xx, 2026-11-26: "A choice per kind of reminder, stored with the profile").
 *
 * One list for every way the game reaches them (their browser, email, Telegram, Farcaster): those
 * ways are the rows above it in the profile's Reminders part ("How to reach me", decisions.md #68),
 * and this says about what. How often email comes is the same stored choice, drawn under the
 * Email row (`EmailCadence`): both read one query, so they never disagree. A choice is the
 * account's, so it needs the wallet's session to change: a tap with none asks for the sign-in
 * first, the same one the rest of the profile uses.
 *
 * Until the player's own choices load, the boxes show the defaults, which is what they get.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Radio, Tick } from "./controls";
import { KIND_INFO, REMINDER_KINDS, effectiveKinds, type EmailCadence as Cadence, type ReminderKind } from "@/lib/notify/kinds";
import { useSets } from "./useSets";

const SESSION_HEADER = "x-lexigotchi-session";
const ERRORS: Record<string, string> = {
  no_session: "Sign in with your wallet to change this.",
  not_configured: "Choices aren’t switched on yet. Try again soon.",
  rate_limited: "Too many changes at once. Try again in a minute.",
};

export interface ReminderChoicesProfile {
  address: string | null;
  sessionToken: string | null;
  ensureToken: () => Promise<string | null>;
}

interface Stored {
  kinds: Record<ReminderKind, boolean>;
  emailCadence: Cadence;
}

/** The stored choices, and one way to change them: shared by the list and the email's cadence. */
function useChoices(p: ReminderChoicesProfile) {
  const qc = useQueryClient();
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState<ReminderKind | "cadence" | null>(null);
  const q = useQuery({
    queryKey: ["reminderKinds", p.address, p.sessionToken],
    enabled: Boolean(p.address && p.sessionToken),
    staleTime: 60_000,
    queryFn: async () => {
      const r = await fetch("/api/profile/reminders", { headers: { [SESSION_HEADER]: p.sessionToken! } });
      const d = (await r.json().catch(() => null)) as ({ ok?: boolean } & Partial<Stored>) | null;
      if (!d?.ok || !d.kinds) throw new Error("reminder choices unavailable");
      return { kinds: d.kinds, emailCadence: d.emailCadence ?? "each" } satisfies Stored;
    },
  });

  /** One change, saved at once: a kind's box, or how often email comes. */
  const save = async (what: ReminderKind | "cadence", body: { kinds?: Partial<Record<ReminderKind, boolean>>; emailCadence?: Cadence }) => {
    setNote(null);
    const token = await p.ensureToken();
    if (!token) return void setNote(ERRORS.no_session);
    setSaving(what);
    try {
      const r = await fetch("/api/profile/reminders", {
        method: "PUT",
        headers: { "content-type": "application/json", [SESSION_HEADER]: token },
        body: JSON.stringify(body),
      });
      const d = (await r.json().catch(() => null)) as ({ ok?: boolean; error?: string } & Partial<Stored>) | null;
      if (d?.ok && d.kinds) qc.setQueryData(["reminderKinds", p.address, token], { kinds: d.kinds, emailCadence: d.emailCadence ?? "each" } satisfies Stored);
      else setNote(ERRORS[d?.error ?? ""] ?? "Couldn’t save that. Try again.");
    } catch {
      setNote("Couldn’t save that. Try again.");
    } finally {
      setSaving(null);
    }
  };

  return { kinds: q.data?.kinds ?? effectiveKinds(null), cadence: q.data?.emailCadence ?? "each", failed: q.isError, save, saving, note };
}

function SaveNote({ note }: { note: string | null }) {
  return note ? (
    <p role="alert" className="mt-2 text-xs font-medium text-candy-ink">
      {note}
    </p>
  ) : null;
}

/** "What to tell me": one tick box per kind of reminder, for every way the game reaches the player. */
export function ReminderChoices({ p }: { p: ReminderChoicesProfile }) {
  const c = useChoices(p);
  const setsNow = useSets();
  const anySets = setsNow.known && setsNow.sets.length > 0;
  // "A new set of words" is offered once the game has a set to speak of (decisions.md, "Reserved
  // word sets"): before the first set exists there is nothing it could tell anyone.
  const shownKinds = REMINDER_KINDS.filter((kind) => kind !== "sets" || anySets);

  return (
    <div>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
        {shownKinds.map((kind) => (
          <li key={kind}>
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <Tick checked={c.kinds[kind]} disabled={c.saving !== null} onChange={(e) => void c.save(kind, { kinds: { [kind]: e.target.checked } })} />
              <span className="min-w-0">
                <span className="block font-medium leading-tight">{KIND_INFO[kind].label}</span>
                <span className="block text-xs text-ink/70">{KIND_INFO[kind].hint}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {c.failed && <p className="mt-2 text-xs text-ink/70">Couldn’t load your choices. These are the usual ones.</p>}
      <SaveNote note={c.note} />
    </div>
  );
}

/** How often email comes: two radio buttons, under the Email row (only for a player with an email). */
export function EmailCadence({ p }: { p: ReminderChoicesProfile }) {
  const c = useChoices(p);
  const label = useId();
  return (
    // A labelled group, not a fieldset: a floated legend pushed the first choice out of the card.
    <div role="radiogroup" aria-labelledby={label} className="space-y-2">
      <div id={label} className="text-xs font-medium text-ink/70">
        How often by email
      </div>
      {(
        [
          ["each", "Each one as it happens", null],
          ["weekly", "One email a week", "In place of the ones that can come every day. A word about to fall asleep, a win, a sale, and a bounty share still come at once."],
        ] as const
      ).map(([value, text, hint]) => (
        <label key={value} className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Radio name="email-cadence" checked={c.cadence === value} disabled={c.saving !== null} onChange={() => void c.save("cadence", { emailCadence: value })} />
          <span className="min-w-0">
            <span className="block font-medium leading-tight">{text}</span>
            {hint && <span className="block text-xs text-ink/70">{hint}</span>}
          </span>
        </label>
      ))}
      <SaveNote note={c.note} />
    </div>
  );
}
