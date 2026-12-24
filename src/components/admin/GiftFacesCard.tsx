"use client";
/**
 * Gift a card face to a list of players (the Shop tab; rules in lib/admin/giftFaces). Pick any face
 * that is a token (a bonus one such as Holidays 2026, or any Shop face), type players' names or paste
 * wallets, check them on the chain, and send `Cosmetics.mintGift` from the owner's wallet.
 *
 * Names come from the gated Players route. Until it answers (or when it refuses), a wallet still
 * works and a name waits: it is never read as nobody's. The players stay once read, since changing to
 * the owner's wallet to send asks the route again, as a wallet that may not have signed in.
 *
 * The check comes first because the contract makes none: a wallet that has the face is left out, and
 * so is one that can't take the token, which would revert the whole send. Changing the face or the
 * list throws the check away, and it runs again after a send. Nobody is sent a second copy: one
 * transaction goes at a time, the list is locked while any send may still land, and a wallet this page
 * sent the face to counts as having it even if the next read is a moment behind the chain.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { getPublicClient } from "@/lib/onchain/reads";
import { withTimeout } from "@/lib/onchain/traceSend";
import { GIFT_BATCH, GIFT_MAX, checkGift, giftChoices, giftIntent, parseRecipients, resolveRecipients, type GiftCheck, type GiftItem, type GiftPlayer, type GiftReader } from "@/lib/admin/giftFaces";
import type { PlayersPayload } from "@/lib/admin/playersData";
import { isAddress, shortAddr } from "@/lib/admin/format";
import type { TxIntent } from "@/lib/admin/tx";
import { NETWORK } from "@/lib/onchain/network";
import { ExecuteButton } from "./ExecuteButton";
import { entryFor, playerLabel, RecipientBox } from "./RecipientBox";
import { useAdminApi } from "./useAdminApi";
import { useConsoleBusy } from "./useAdminExecute";
import { useDeployments } from "./useDeployments";
import { AdminCard, Banner, Field, Select } from "./ui";
import { CircleNotch, MagnifyingGlass, Warning } from "./icons";

/** Who this page sent which face to (`contract:id:wallet`), kept through a tab switch. */
const gave = new Set<string>();

const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

function WalletList({ title, wallets, nameOf }: { title: string; wallets: readonly string[]; nameOf: ReadonlyMap<string, string> }) {
  if (wallets.length === 0) return null;
  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-bold">{title}</summary>
      <ul className="mt-1 max-h-40 overflow-y-auto pl-4 font-mono text-[11px] text-ink/70">
        {wallets.map((w) => (
          <li key={w}>
            {w} {nameOf.get(w) && <span className="font-sans font-bold">{nameOf.get(w)}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** `items`: the Shop's items with what each one is, or null when that couldn't be read. */
export function GiftFacesCard({ items, loading, reload }: { items: readonly GiftItem[] | null; loading: boolean; reload: () => void }) {
  const d = useDeployments();
  const cosmetics = d?.contracts.cosmetics ?? null;
  const choices = useMemo(() => giftChoices(items ?? []), [items]);
  const busy = useConsoleBusy();
  const run = useRef(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ key: string; result: GiftCheck } | null>(null);
  /** What the last send was, so its result stays in view once the check leaves everyone out. */
  const [sent, setSent] = useState<{ key: string; intent: TxIntent } | null>(null);

  const choice = choices.find((c) => String(c.id) === picked) ?? null;
  const api = useAdminApi<PlayersPayload>("/api/admin/players");
  const [players, setPlayers] = useState<readonly GiftPlayer[] | null>(null);
  useEffect(() => {
    if (api.data?.findable) setPlayers(api.data.players);
  }, [api.data]);
  const nameOf = useMemo(
    () => new Map((players ?? []).flatMap((p) => (p.name || p.xUsername ? p.wallets.map((w) => [w.address, playerLabel(p)] as const) : []))),
    [players],
  );
  const list = useMemo(() => resolveRecipients(text, players), [text, players]);
  const wallets = useMemo(() => list.to.map((r) => r.wallet), [list]);
  /** A known player's other wallets: the face in any of them is theirs already. */
  const alsoOf = useMemo(
    () => new Map(list.to.map((r) => [r.wallet, (r.player?.wallets ?? []).map((w) => w.address as `0x${string}`).filter((w) => w !== r.wallet).sort()])),
    [list],
  );
  const named = list.to.filter((r) => r.player?.name || r.player?.xUsername);
  const key = `${cosmetics}|${choice?.id}|${wallets.map((w) => [w, ...alsoOf.get(w)!].join("+")).join(",")}`;
  const result = checked?.key === key ? checked.result : null;
  const live = cosmetics !== null && isAddress(cosmetics);
  const tooMany = wallets.length > GIFT_MAX;
  const unclear = list.bad.length + list.nobody.length + list.several.length + list.unread.length > 0;
  const canCheck = live && d?.chainId === NETWORK.id && choice !== null && wallets.length > 0 && !unclear && !tooMany && !checking && !busy;

  const check = async () => {
    if (!live || !choice) return;
    const mine = ++run.current; // an older check that answers late is dropped
    setChecking(true);
    setProblem(null);
    setChecked(null);
    try {
      const got = await withTimeout(
        checkGift(getPublicClient() as unknown as GiftReader, { cosmetics: cosmetics as `0x${string}`, id: choice.id, wallets, alsoOf }),
        45_000,
        null,
      );
      if (!got) throw new Error("timed out");
      if (mine !== run.current) return;
      const has = (w: string) => [w, ...(alsoOf.get(w as `0x${string}`) ?? [])].some((x) => gave.has(`${cosmetics}:${choice.id}:${x}`));
      setChecked({ key, result: { ...got, held: [...got.held, ...got.send.filter(has)], send: got.send.filter((w) => !has(w)) } });
    } catch {
      if (mine === run.current) setProblem("The wallets couldn’t be checked, so nothing can be sent yet. Try again.");
    } finally {
      if (mine === run.current) setChecking(false);
    }
  };

  const next = result && choice ? giftIntent(cosmetics, choice.id, result.send) : null;
  const shown = next ?? (sent?.key === key ? sent.intent : null);
  const settled = (step: string) => {
    if (!shown || !choice) return;
    if (step === "done") for (const w of parseRecipients(shown.args[0].value).wallets) gave.add(`${cosmetics}:${choice.id}:${w}`);
    setSent({ key, intent: shown });
    void check();
  };

  return (
    <AdminCard title="Gift a card face">
      <p className="max-w-prose text-xs text-ink/60">
        Sends one of the face to each player, free, as the same token a Shop purchase gives. The wallet that owns Cosmetics signs it and pays
        the gas. It can&rsquo;t be taken back, and the game sends the player no message about it.
      </p>
      {!live ? (
        <p className="mt-3 text-sm text-ink/70">No Cosmetics contract on {NETWORK.name}, so there are no faces to send.</p>
      ) : (
        <div className="mt-3 max-w-2xl space-y-3">
          <Field label="Card face" hint={loading ? "reading the Shop’s faces…" : undefined}>
            <Select
              value={picked ?? ""}
              onChange={(v) => !busy && setPicked(v)}
              options={[
                { value: "", label: "Choose a face" },
                ...choices.map((c) => ({ value: String(c.id), label: `${c.name} (${c.from === "bonus" ? "bonus, never sold" : `Shop item ${c.id}`})` })),
              ]}
            />
          </Field>
          {!loading && items === null && (
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              <span className="text-xs">
                The Shop&rsquo;s faces couldn&rsquo;t be read, so only the bonus ones are listed.{" "}
                <button className="font-bold underline" onClick={reload}>
                  Read them again
                </button>
              </span>
            </Banner>
          )}
          {choice && choice.maxSupply > 0 && (
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              <span className="text-xs">
                This is a limited edition of {choice.maxSupply.toLocaleString("en-US")}. A gift isn&rsquo;t a sale: it doesn&rsquo;t count toward the
                limit, so more than that many can exist.
              </span>
            </Banner>
          )}

          <RecipientBox
            value={text}
            onChange={setText}
            players={players}
            disabled={busy}
            invalid={list.bad.length > 0 || tooMany}
            hint={wallets.length > 0 ? `${n(wallets.length, "wallet")}${list.repeats ? `, ${n(list.repeats, "repeat")} left out` : ""}` : `up to ${GIFT_MAX}`}
          />
          {named.length > 0 && (
            <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs">
              {named.map((r) => (
                <li key={r.wallet} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-bold">{playerLabel(r.player!)}</span>
                  <span className="break-all font-mono text-[11px] text-ink/70">{r.wallet}</span>
                  {r.player!.wallets.length > 1 && (
                    <span className="text-[11px] text-ink/50">
                      {r.wallet === r.player!.mainWallet ? "their main wallet" : "one of their wallets"} ({r.player!.wallets.length} linked)
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {list.unread.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink/70">
              {api.loading ? (
                <span>Reading the players&rsquo; names…</span>
              ) : api.refusal ? (
                <>
                  <span>Names need an operator&rsquo;s sign-in: {api.refusal.hint} Wallet addresses work without it.</span>
                  {api.refusal.error === "sign_in" && api.canSignIn && (
                    <button type="button" className="font-bold underline" disabled={api.signingIn} onClick={() => void api.signIn()}>
                      {api.signingIn ? "Waiting for the wallet…" : "Sign in"}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span>The players&rsquo; names couldn&rsquo;t all be read, so names can&rsquo;t be used yet. Wallet addresses work.</span>
                  <button type="button" className="font-bold underline" onClick={() => api.reload()}>
                    Read them again
                  </button>
                </>
              )}
            </div>
          )}
          {list.nobody.length > 0 && (
            <p className="break-all text-xs text-candy">
              No player here goes by {list.nobody.slice(0, 5).join(", ")}
              {list.nobody.length > 5 ? ` and ${list.nobody.length - 5} more` : ""}. Check the spelling, or paste the wallet.
            </p>
          )}
          {list.several.map((s) => (
            <div key={s.typed} className="text-xs text-candy">
              {n(s.players.length, "player")} go by {s.typed}. Which one?
              <span className="ml-2 inline-flex flex-wrap gap-2">
                {s.players.map((p) => (
                  <button
                    key={p.address}
                    type="button"
                    disabled={busy}
                    className="font-mono text-[11px] text-ink underline"
                    onClick={() => setText(text.split(/([\s,;"'[\]]+)/).map((part) => (part === s.typed ? entryFor(players ?? [], p) : part)).join(""))}
                  >
                    {playerLabel(p)} {shortAddr(p.mainWallet)}
                  </button>
                ))}
              </span>
            </div>
          ))}
          {list.bad.length > 0 && (
            <p className="break-all text-xs text-candy">
              Not a wallet address: {list.bad.slice(0, 5).join(", ")}
              {list.bad.length > 5 ? ` and ${list.bad.length - 5} more` : ""}. Fix or remove {list.bad.length === 1 ? "it" : "them"} first.
            </p>
          )}
          {tooMany && <p className="text-xs text-candy">That is more than {GIFT_MAX} wallets. Send them in parts.</p>}

          <button
            type="button"
            onClick={() => void check()}
            disabled={!canCheck}
            className="inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink bg-paper px-3 py-1.5 text-xs font-extrabold disabled:cursor-not-allowed disabled:border-ink/40 disabled:text-ink/40"
          >
            {checking ? <CircleNotch weight="bold" size={13} className="animate-spin" /> : <MagnifyingGlass weight="bold" size={13} />}
            {checking ? "Checking…" : "Check the wallets"}
          </button>
          {busy && <p className="text-xs text-ink/60">A send from this console is in progress or isn&rsquo;t confirmed yet, so the list is locked.</p>}
          {problem && <p className="text-xs text-candy">{problem}</p>}

          {result && (
            <div className="space-y-1.5">
              <p className="text-sm font-bold">
                {result.send.length > 0 ? `${choice!.name} goes to ${n(result.send.length, "wallet")}.` : "Nobody on this list is left to send it to."}
              </p>
              <WalletList title={`${n(result.send.length, "wallet")} will get it`} nameOf={nameOf} wallets={result.send} />
              <WalletList title={`${n(result.held.length, "wallet")} left out: has it already`} nameOf={nameOf} wallets={result.held} />
              <WalletList title={`${n(result.refuses.length, "wallet")} left out: a contract that can’t take it`} nameOf={nameOf} wallets={result.refuses} />
              {result.send.length > GIFT_BATCH && (
                <p className="text-xs text-ink/60">
                  The first {GIFT_BATCH} go in this send. When it lands, the card checks again and offers the next {GIFT_BATCH}.
                </p>
              )}
            </div>
          )}
          {shown && <ExecuteButton intents={[shown]} ready early confirmPhrase="gift" label="Send it in wallet" onSettled={settled} />}
        </div>
      )}
    </AdminCard>
  );
}
