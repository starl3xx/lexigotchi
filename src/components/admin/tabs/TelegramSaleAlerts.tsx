"use client";
/**
 * The settings of the bot's Market sale posts in the Telegram group (lib/telegramSales.ts says the
 * rule), in the Broadcast tab: whether it posts word sales and from what total, whether it posts
 * letter sales and from what total, and how many sale posts a day at most. Gated on the server
 * (`/api/admin/telegram/sales`). The bot's next run, within five minutes, follows what is saved here.
 *
 * Imports only TYPES from the route and VALUES from the pure settings file: a server module here
 * would put the Postgres driver in the browser bundle (.claude/rules/admin.md).
 */
import { useEffect, useState } from "react";
import type { TelegramSalesState } from "@/app/api/admin/telegram/sales/route";
import { SALE_ALERT_LIMITS, checkSaleAlertSettings, type SaleAlertSettings } from "@/lib/telegramSaleSettings";
import { NETWORK } from "@/lib/onchain/network";
import { useAdminApi } from "../useAdminApi";
import { GatedState } from "../GatedState";
import { when } from "../time";
import { AdminCard, Banner, Field, KeyVal, Spinner, TextField, Toggle, type Tone } from "../ui";
import { Info, Storefront, Warning } from "../icons";

type Draft = { words: boolean; wordMinUsd: string; letters: boolean; letterMinUsd: string; perDay: string };

const draftOf = (s: SaleAlertSettings): Draft => ({
  words: s.words,
  wordMinUsd: String(s.wordMinUsd),
  letters: s.letters,
  letterMinUsd: String(s.letterMinUsd),
  perDay: String(s.perDay),
});
const asNumber = (v: string): number => (v.trim() === "" ? NaN : Number(v));

export function TelegramSaleAlerts() {
  const api = useAdminApi<TelegramSalesState>("/api/admin/telegram/sales");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: Tone; text: string } | null>(null);

  // The form starts from what the bot follows, and again after each save.
  const settings = api.data?.settings;
  useEffect(() => {
    if (settings) setDraft(draftOf(settings));
  }, [settings]);

  const title = (
    <span className="inline-flex items-center gap-1.5">
      <Storefront weight="bold" size={14} /> Telegram: Market sales
    </span>
  );
  if (api.refusal) {
    return <GatedState refusal={api.refusal} canSignIn={api.canSignIn} signIn={api.signIn} signingIn={api.signingIn} signInError={api.signInError} address={api.address} />;
  }
  const data = api.data;
  if (!data || !draft) {
    return (
      <AdminCard title={title}>
        {api.error ? <span className="text-xs text-candy">{api.error}</span> : <Spinner />}
      </AdminCard>
    );
  }
  if (data.ready !== true) {
    return (
      <AdminCard title={title}>
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          <span className="text-xs">
            {data.ready === "no_table"
              ? "Migration 0026 (app_values) hasn’t run, so the bot posts no Market sales yet. Run it, and the bot posts from its next run."
              : "The settings couldn’t be read, so the bot posts no Market sales until they can. Try again in a minute."}
          </span>
        </Banner>
      </AdminCard>
    );
  }

  const candidate: SaleAlertSettings = {
    words: draft.words,
    wordMinUsd: asNumber(draft.wordMinUsd),
    letters: draft.letters,
    letterMinUsd: asNumber(draft.letterMinUsd),
    perDay: asNumber(draft.perDay),
  };
  const checked = checkSaleAlertSettings(candidate);
  const changed = JSON.stringify(candidate) !== JSON.stringify(data.settings);

  const save = async () => {
    if (!checked.ok) return;
    setBusy(true);
    setSaid(null);
    const res = await api.send<TelegramSalesState>("/api/admin/telegram/sales", { settings: checked.settings });
    setBusy(false);
    if (res.ok) {
      setSaid({ tone: "accent", text: "Saved. The bot follows it from its next run, within five minutes." });
      api.reload();
    } else {
      setSaid({ tone: "error", text: `Not saved: ${res.error}` });
    }
  };

  const set = (k: keyof Omit<Draft, "words" | "letters">) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });
  const range = (k: keyof typeof SALE_ALERT_LIMITS) => `${SALE_ALERT_LIMITS[k].min.toLocaleString("en-US")} to ${SALE_ALERT_LIMITS[k].max.toLocaleString("en-US")}`;

  return (
    <AdminCard title={title}>
      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">
          The bot posts in the Telegram group when something sells on the Market, one post per purchase, within half an hour of it. Each kind is posted
          when what the buyer paid for it adds up to at least its floor, at $WORD&apos;s value now{NETWORK.isTestnet ? " (test $WORD counts at real $WORD’s value)" : ""}; a
          floor of 0 posts every sale of that kind. The post gives the word or letters and the $WORD paid, never a dollar figure, and names nobody.
        </span>
      </Banner>

      <div className="mt-4 space-y-1">
        <KeyVal k="Sale posts in the last 24 hours" v={data.postsToday === null ? "couldn’t be read" : `${data.postsToday} of ${data.settings.perDay}`} mono />
      </div>

      <div className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Toggle checked={draft.words} onChange={(words) => setDraft({ ...draft, words })} label="Post word sales" />
            <Field label="From (US dollars)" hint={`${range("wordMinUsd")}; 0 is every word sale`}>
              <TextField inputMode="numeric" value={draft.wordMinUsd} onChange={set("wordMinUsd")} invalid={!Number.isInteger(candidate.wordMinUsd)} />
            </Field>
          </div>
          <div className="space-y-2">
            <Toggle checked={draft.letters} onChange={(letters) => setDraft({ ...draft, letters })} label="Post letter sales" />
            <Field label="From (US dollars)" hint={`${range("letterMinUsd")}; 0 is every letter sale`}>
              <TextField inputMode="numeric" value={draft.letterMinUsd} onChange={set("letterMinUsd")} invalid={!Number.isInteger(candidate.letterMinUsd)} />
            </Field>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="At most (sale posts a day)" hint={range("perDay")}>
            <TextField inputMode="numeric" value={draft.perDay} onChange={set("perDay")} invalid={!Number.isInteger(candidate.perDay)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => void save()}
            disabled={busy || !checked.ok || !changed}
            className="inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink bg-teal px-3 py-1.5 text-sm font-extrabold text-ink shadow-[3px_3px_0_#1b1714] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-40"
          >
            {busy ? "Saving…" : "Save"}
          </button>
          <span className="text-xs text-ink/60">
            {!checked.ok ? checked.why : data.saved ? `Last saved ${when(data.saved.at)}${data.saved.by ? ` by ${data.saved.by}` : ""}.` : "Nobody has saved these yet: they are the defaults."}
          </span>
        </div>
      </div>

      {said && (
        <div className="mt-4">
          <Banner tone={said.tone} icon={<Info weight="bold" size={14} />}>
            <span className="text-xs">{said.text}</span>
          </Banner>
        </div>
      )}
    </AdminCard>
  );
}
