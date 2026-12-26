"use client";
/**
 * Pre-wallet collab-drop email signup under the Founding Partners (Clanker & Doodles) cards on `/`.
 * Zero wallet imports, flat tints, double opt-in via POST /api/waitlist, one-click unsubscribe.
 */
import { useState, type FormEvent } from "react";
import { EnvelopeSimple } from "@/components/game/ui/icons";

const ERRORS: Record<string, string> = {
  bad_email: "That doesn’t look like an email address.",
  rate_limited: "Too many requests just now. Try again in a few minutes.",
  send_failed: "Couldn’t send the confirmation email. Try again in a moment.",
  disabled: "Email alerts aren’t turned on right now.",
  unavailable: "Couldn’t reach the list just now. Try again in a moment.",
};

export function CollabAlertSignup() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: trimmed, topic: "collabs" }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(ERRORS[data.error ?? ""] ?? "Something went wrong. Try again.");
        return;
      }
      setDone(true);
      setEmail("");
    } catch {
      setError("Couldn’t reach the server. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cel mt-4 rounded-2xl bg-tileFace px-5 py-4 sm:px-6 sm:py-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-card text-ink"
          >
            <EnvelopeSimple weight="bold" size={20} />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base font-extrabold leading-snug text-ink sm:text-lg">
              Get a heads-up when collab sets unlock
            </h3>
            <p className="mt-0.5 text-sm leading-snug text-ink/70">
              No wallet needed. Double opt-in for Clanker and Doodles drop alerts, with one-click unsubscribe.
            </p>
          </div>
        </div>

        {done ? (
          <p
            role="status"
            className="rounded-xl border-2 border-teal-ink/40 bg-wash-teal px-4 py-2.5 text-sm font-medium text-teal-ink lg:max-w-sm"
          >
            Check your inbox for a confirmation link. Nothing is saved until you click it.
          </p>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} className="w-full lg:max-w-md">
            <label htmlFor="collab-alert-email" className="sr-only">
              Email address for collab drop alerts
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="collab-alert-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="you@example.com"
                aria-invalid={error ? true : undefined}
                className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-ink bg-card px-3.5 text-base font-medium text-ink placeholder:text-ink/40 sm:text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="cel press inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-ink px-5 font-display text-sm font-extrabold text-paper disabled:opacity-60"
              >
                {busy ? "Sending…" : "Notify me"}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-candy-ink">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
