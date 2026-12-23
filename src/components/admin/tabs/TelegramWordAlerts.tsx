"use client";
/**
 * The settings of the bot's $WORD posts in the Telegram group (lib/telegramWord.ts says the rule), in the
 * Broadcast tab: whether it posts moves, how far $WORD must move, how long the move must hold, and
 * how many move posts a day at most; and whether it posts big buys, from what size, and how many a day. Gated on the server (`/api/admin/telegram/word`). The bot's next run,
 * within five minutes, follows what is saved here.
 *
 * It also shows what the bot is watching: where $WORD stood at its last post and how far it has
 * moved since, so a quiet group can be told apart from a broken read.
 *
 * Imports only TYPES from the route and VALUES from the pure settings file: a server module here
 * would put the Postgres driver in the browser bundle (.claude/rules/admin.md).
 */
import { useEffect, useState } from "react";
import type { TelegramWordState } from "@/app/api/admin/telegram/word/route";
import { WORD_ALERT_LIMITS, checkWordAlertSettings, type WordAlertSettings } from "@/lib/telegramWordSettings";
import { useAdminApi } from "../useAdminApi";
import { GatedState } from "../GatedState";
import { when } from "../time";
import { AdminCard, Banner, Field, KeyVal, Spinner, TextField, Toggle, type Tone } from "../ui";
import { Info, TrendUp, Warning } from "../icons";

type Draft = { moves: boolean; movePct: string; holdMinutes: string; perDay: string; bigBuys: boolean; bigBuyUsd: string; buysPerDay: string };

const draftOf = (s: WordAlertSettings): Draft => ({
  moves: s.moves,
  movePct: String(s.movePct),
  holdMinutes: String(s.holdMinutes),
  perDay: String(s.perDay),
  bigBuys: s.bigBuys,
  bigBuyUsd: String(s.bigBuyUsd),
  buysPerDay: String(s.buysPerDay),
});
const asNumber = (v: string): number => (v.trim() === "" ? NaN : Number(v));
const signed = (c: number) => `${c >= 0 ? "+" : ""}${(c * 100).toFixed(1)}%`;

export function TelegramWordAlerts() {
  const api = useAdminApi<TelegramWordState>("/api/admin/telegram/word");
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
      <TrendUp weight="bold" size={14} /> Telegram: $WORD moves and big buys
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
              ? "Migration 0026 (app_values) hasn’t run, so the bot posts nothing about $WORD yet. Run it, and the bot starts watching on its next run."
              : "The settings couldn’t be read, so the bot posts nothing about $WORD until they can. Try again in a minute."}
          </span>
        </Banner>
      </AdminCard>
    );
  }

  const candidate: WordAlertSettings = {
    moves: draft.moves,
    movePct: asNumber(draft.movePct),
    holdMinutes: asNumber(draft.holdMinutes),
    perDay: asNumber(draft.perDay),
    bigBuys: draft.bigBuys,
    bigBuyUsd: asNumber(draft.bigBuyUsd),
    buysPerDay: asNumber(draft.buysPerDay),
  };
  const checked = checkWordAlertSettings(candidate);
  const changed = JSON.stringify(candidate) !== JSON.stringify(data.settings);

  const save = async () => {
    if (!checked.ok) return;
    setBusy(true);
    setSaid(null);
    const res = await api.send<TelegramWordState>("/api/admin/telegram/word", { settings: checked.settings });
    setBusy(false);
    if (res.ok) {
      setSaid({ tone: "accent", text: "Saved. The bot follows it from its next run, within five minutes." });
      api.reload();
    } else {
      setSaid({ tone: "error", text: `Not saved: ${res.error}` });
    }
  };

  const set = (k: keyof Omit<Draft, "moves" | "bigBuys">) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });
  const range = (k: keyof typeof WORD_ALERT_LIMITS) => `${WORD_ALERT_LIMITS[k].min.toLocaleString("en-US")} to ${WORD_ALERT_LIMITS[k].max.toLocaleString("en-US")}`;

  return (
    <AdminCard title={title}>
      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">
          The bot remembers where $WORD stood at its last post, and posts in the Telegram group when $WORD has moved this far from there and stayed past
          it this long. Each post starts the count again. It gives the move as a percent and what it did to a pack&apos;s cost in the game, never a dollar
          figure (docs/messaging.md). A big buy is posted when the ETH paid is worth at least the amount below at ETH&apos;s rate now; the post gives
          the $WORD bought and the ETH paid, and names nobody.
        </span>
      </Banner>

      <div className="mt-4 space-y-1">
        {data.watch ? (
          <>
            <KeyVal k="Watching since" v={when(data.watch.at)} />
            <KeyVal k="$WORD since then" v={data.watch.change === null ? "couldn’t be read" : signed(data.watch.change)} mono />
            <KeyVal k="Move posts in the last 24 hours" v={`${data.watch.postsToday} of ${data.settings.perDay}`} mono />
          </>
        ) : (
          <span className="text-xs text-ink/60">
            {data.unread.watch
              ? "Couldn’t read what the bot remembers just now. Try again in a minute."
              : data.settings.moves
                ? "The bot starts watching $WORD on its next run (every five minutes)."
                : "Not watching: $WORD posts are off."}
          </span>
        )}
      </div>

      <div className="mt-1 space-y-1">
        {data.buys ? (
          <>
            <KeyVal k="Big buys read through" v={when(data.buys.at)} />
            <KeyVal k="Big-buy posts in the last 24 hours" v={`${data.buys.postsToday} of ${data.settings.buysPerDay}`} mono />
          </>
        ) : (
          <span className="text-xs text-ink/60">
            {data.unread.buys
              ? "Couldn’t read where the bot stopped reading big buys just now. Try again in a minute."
              : data.settings.bigBuys
                ? "The bot reads the pool for big buys from its next run."
                : "Big-buy posts are off."}
          </span>
        )}
      </div>

      <div className="mt-4 space-y-3">
        <Toggle checked={draft.moves} onChange={(moves) => setDraft({ ...draft, moves })} label="Post when $WORD moves" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Move (percent)" hint={range("movePct")}>
            <TextField inputMode="numeric" value={draft.movePct} onChange={set("movePct")} invalid={!Number.isInteger(candidate.movePct)} />
          </Field>
          <Field label="Must hold for (minutes)" hint={`${range("holdMinutes")}; 0 is one reading`}>
            <TextField inputMode="numeric" value={draft.holdMinutes} onChange={set("holdMinutes")} invalid={!Number.isInteger(candidate.holdMinutes)} />
          </Field>
          <Field label="At most (posts a day)" hint={range("perDay")}>
            <TextField inputMode="numeric" value={draft.perDay} onChange={set("perDay")} invalid={!Number.isInteger(candidate.perDay)} />
          </Field>
        </div>
        <Toggle checked={draft.bigBuys} onChange={(bigBuys) => setDraft({ ...draft, bigBuys })} label="Post big buys" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="A big buy is at least (US dollars)" hint={range("bigBuyUsd")}>
            <TextField inputMode="numeric" value={draft.bigBuyUsd} onChange={set("bigBuyUsd")} invalid={!Number.isInteger(candidate.bigBuyUsd)} />
          </Field>
          <Field label="At most (big-buy posts a day)" hint={range("buysPerDay")}>
            <TextField inputMode="numeric" value={draft.buysPerDay} onChange={set("buysPerDay")} invalid={!Number.isInteger(candidate.buysPerDay)} />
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
