"use client";
/**
 * Gift a card face to a list of wallets (the Shop tab; rules in lib/admin/giftFaces). Pick any face
 * that is a token (a bonus one such as Holidays 2026, or any Shop face), paste the wallets, check
 * them on the chain, and send `Cosmetics.mintGift` from the owner's wallet.
 *
 * The check comes first because the contract makes none: a wallet that has the face is left out, and
 * so is one that can't take the token, which would revert the whole send. Changing the face or the
 * list throws the check away, and it runs again after a send.
 */
import { useMemo, useState } from "react";
import { getPublicClient } from "@/lib/onchain/reads";
import { withTimeout } from "@/lib/onchain/traceSend";
import { GIFT_BATCH, GIFT_MAX, checkGift, giftChoices, giftIntents, parseRecipients, type GiftCheck, type GiftReader } from "@/lib/admin/giftFaces";
import { isAddress } from "@/lib/admin/format";
import type { ItemMeta } from "@/lib/shop/rules";
import type { TxIntent } from "@/lib/admin/tx";
import { NETWORK } from "@/lib/onchain/network";
import { ExecuteButton } from "./ExecuteButton";
import { useDeployments } from "./useDeployments";
import { AdminCard, Banner, Field, Select, useFetch } from "./ui";
import { CircleNotch, MagnifyingGlass, Warning } from "./icons";

interface ShopItems {
  metaKnown: boolean;
  items: { id: number; maxSupply: number; meta: ItemMeta | null }[];
}

const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

function WalletList({ title, wallets }: { title: string; wallets: readonly string[] }) {
  if (wallets.length === 0) return null;
  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-bold">{title}</summary>
      <ul className="mt-1 max-h-40 overflow-y-auto pl-4 font-mono text-[11px] text-ink/70">
        {wallets.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </details>
  );
}

export function GiftFacesCard() {
  const d = useDeployments();
  const cosmetics = d?.contracts.cosmetics ?? null;
  const shop = useFetch<ShopItems>("/api/shop");
  const choices = useMemo(() => giftChoices(shop.data?.metaKnown ? shop.data.items : []), [shop.data]);
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ key: string; result: GiftCheck } | null>(null);
  /** What the last send was, so its result stays in view once the check leaves everyone out. */
  const [sent, setSent] = useState<{ key: string; intents: TxIntent[] } | null>(null);

  const choice = choices.find((c) => String(c.id) === picked) ?? null;
  const list = useMemo(() => parseRecipients(text), [text]);
  const key = `${cosmetics}|${choice?.id}|${list.wallets.join(",")}`;
  const result = checked?.key === key ? checked.result : null;
  const live = cosmetics !== null && isAddress(cosmetics);
  const tooMany = list.wallets.length > GIFT_MAX;
  const canCheck = live && d?.chainId === NETWORK.id && choice !== null && list.wallets.length > 0 && list.bad.length === 0 && !tooMany && !checking;

  const check = async () => {
    if (!live || !choice) return;
    setChecking(true);
    setProblem(null);
    setChecked(null);
    try {
      const got = await withTimeout(
        checkGift(getPublicClient() as unknown as GiftReader, { cosmetics: cosmetics as `0x${string}`, id: choice.id, wallets: list.wallets }),
        45_000,
        null,
      );
      if (!got) throw new Error("timed out");
      setChecked({ key, result: got });
    } catch {
      setProblem("The wallets couldn’t be checked, so nothing can be sent yet. Try again.");
    } finally {
      setChecking(false);
    }
  };

  const intents = result && choice ? giftIntents(cosmetics, choice.id, result.send) : [];
  const shown = intents.length > 0 ? intents : sent?.key === key ? sent.intents : [];

  return (
    <AdminCard title="Gift a card face">
      <p className="max-w-prose text-xs text-ink/60">
        Sends one of the face to each wallet, free, as the same token a Shop purchase gives. The wallet that owns Cosmetics signs it and pays
        the gas. It can&rsquo;t be taken back, and the game sends the player no message about it.
      </p>
      {!live ? (
        <p className="mt-3 text-sm text-ink/70">No Cosmetics contract on {NETWORK.name}, so there are no faces to send.</p>
      ) : (
        <div className="mt-3 max-w-2xl space-y-3">
          <Field label="Card face" hint={shop.loading ? "reading the Shop’s faces…" : undefined}>
            <Select
              value={picked ?? ""}
              onChange={setPicked}
              options={[
                { value: "", label: "Choose a face" },
                ...choices.map((c) => ({ value: String(c.id), label: `${c.name} (${c.from === "bonus" ? "bonus, never sold" : `Shop item ${c.id}`})` })),
              ]}
            />
          </Field>
          {!shop.loading && !shop.data?.metaKnown && (
            <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
              <span className="text-xs">
                The Shop&rsquo;s faces couldn&rsquo;t be read, so only the bonus ones are listed.{" "}
                <button className="font-bold underline" onClick={shop.reload}>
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

          <Field
            label="Wallets"
            hint={list.wallets.length > 0 ? `${n(list.wallets.length, "wallet")}${list.repeats ? `, ${n(list.repeats, "repeat")} left out` : ""}` : `up to ${GIFT_MAX}`}
          >
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              spellCheck={false}
              placeholder={"0x…\n0x…"}
              className={`w-full rounded-xl border-[3px] ${list.bad.length || tooMany ? "border-candy" : "border-ink"} bg-card px-3 py-2 font-mono text-xs outline-none focus:bg-paper-dark/40`}
            />
          </Field>
          {list.bad.length > 0 && (
            <p className="break-all text-xs text-candy">
              Not a wallet address: {list.bad.slice(0, 5).join(", ")}
              {list.bad.length > 5 ? ` and ${list.bad.length - 5} more` : ""}. Fix or remove {list.bad.length === 1 ? "it" : "them"} first. An ENS or
              Farcaster name can&rsquo;t be used here.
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
          {problem && <p className="text-xs text-candy">{problem}</p>}

          {result && (
            <div className="space-y-1.5">
              <p className="text-sm font-bold">
                {result.send.length > 0 ? `${choice!.name} goes to ${n(result.send.length, "wallet")}.` : "Nobody on this list is left to send it to."}
              </p>
              <WalletList title={`${n(result.send.length, "wallet")} will get it`} wallets={result.send} />
              <WalletList title={`${n(result.held.length, "wallet")} left out: has it already`} wallets={result.held} />
              <WalletList title={`${n(result.refuses.length, "wallet")} left out: a contract that can’t take it`} wallets={result.refuses} />
              {intents.length > 1 && <p className="text-xs text-ink/60">It goes in {intents.length} transactions, {GIFT_BATCH} wallets in each.</p>}
            </div>
          )}
          {shown.length > 0 && (
            <ExecuteButton
              intents={shown}
              ready
              confirmPhrase="gift"
              label="Send it in wallet"
              onSettled={() => {
                setSent({ key, intents: shown });
                void check();
              }}
            />
          )}
        </div>
      )}
    </AdminCard>
  );
}
