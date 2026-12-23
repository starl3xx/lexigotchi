"use client";
/**
 * Who the game says you are: your picture, name, and wallet, where the name comes from, and your
 * badges. A name and picture come only from a linked account, never typed in (Jake, 2026-11-23:
 * "only if it's tied to X or FC"). With both linked the player picks which, and saving that needs
 * a wallet session (useProfile): one free signature that proves the wallet is theirs.
 */
import { useState } from "react";
import { useAccount } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { Button } from "../primitives";
import { CircleNotch, Wallet } from "../ui/icons";
import { GameIcon } from "../GameIcon";
import { Radio } from "../controls";
import { useViewer } from "../useViewer";
import { resolveIdentity, useProfile } from "../useProfile";
import { WordmarkMedallion, wordmarkLabel } from "../WordmarkMedallion";
import { Tooltip } from "../Tooltip";
import type { PinnedWordmarkSummary } from "@/lib/wordmarks";
import type { NameSource } from "@/lib/profile/rules";
import { Note, Quiet, shortAddress } from "./parts";

export function You({ pinned = null }: { pinned?: PinnedWordmarkSummary | null }) {
  const viewer = useViewer();
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const p = useProfile();
  const me = resolveIdentity(viewer, p.profile);
  const [choosing, setChoosing] = useState(false);
  const x = p.profile?.x ?? null;
  const sources: { id: NameSource; label: string; pfpUrl: string | null }[] = [
    // A name source needs a name: Farcaster counts once its username is known.
    ...(viewer.isAuthed && viewer.username ? [{ id: "farcaster" as const, label: `@${viewer.username}`, pfpUrl: viewer.pfpUrl }] : []),
    ...(x ? [{ id: "x" as const, label: `@${x.username}`, pfpUrl: x.pfpUrl }] : []),
  ];
  const from = me.source === "x" ? "X" : me.source === "farcaster" ? "Farcaster" : null;
  const unlockWith = p.xEnabled ? "X or Farcaster" : "Farcaster";
  const canChoose = sources.length > 1 && p.enabled;

  return (
    <div className="pb-4">
      <div className="flex items-center gap-3">
        {me.pfpUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.pfpUrl} alt="" width={64} height={64} decoding="async" referrerPolicy="no-referrer" className="h-16 w-16 shrink-0 rounded-full border-[3px] border-ink object-cover" />
        ) : (
          // gi-host: the face blinks on hover (A3)
          <span className="gi-host flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-paper-dark text-ink/70">
            <GameIcon name="awake" size={32} place="badge" />
          </span>
        )}
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex flex-wrap items-center gap-2">
            <div className="truncate font-display text-xl font-extrabold">{me.name ?? (address ? shortAddress(address) : "No wallet yet")}</div>
            {pinned && (
              <Tooltip label={`Pinned Wordmark: ${wordmarkLabel(pinned.id, pinned.tier)}`} side="bottom">
                <span className="wm-host inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink/20 bg-card py-0.5 pl-1 pr-2.5 text-xs font-medium text-ink">
                  <WordmarkMedallion id={pinned.id} tier={pinned.tier} size="xs" />
                  <span>{wordmarkLabel(pinned.id, pinned.tier)}</span>
                </span>
              </Tooltip>
            )}
          </div>
          <div className="mt-0.5 text-xs text-ink/70">
            {!address ? (
              "Your wallet is your account"
            ) : (
              <>
                {me.name && <span className="font-mono">{shortAddress(address)} · </span>}
                {from ? `Name and picture from ${from}` : `Link ${unlockWith} for a name and picture`}
                {canChoose && (
                  <>
                    {" · "}
                    <Quiet onClick={() => setChoosing((c) => !c)}>{choosing ? "Done" : "Change"}</Quiet>
                  </>
                )}
              </>
            )}
          </div>
        </div>
        {!address && viewer.environment === "web" && openConnectModal && (
          <Button size="sm" variant="teal" onClick={openConnectModal}>
            <Wallet weight="bold" /> Connect
          </Button>
        )}
      </div>

      {choosing && canChoose && (
        <div className="mt-3 pl-[76px]">
          {!p.signedIn ? (
            <>
              <p className="text-sm text-ink/70">To choose which account names you, sign in with your wallet. It’s free and sends nothing.</p>
              <Button size="sm" variant="teal" className="mt-2" disabled={p.busy || !p.address} onClick={() => void p.signIn()}>
                {p.busy ? <CircleNotch className="animate-spin" /> : <Wallet weight="bold" />}
                {p.busy ? "Check your wallet…" : "Sign in with wallet"}
              </Button>
            </>
          ) : (
            <div className="space-y-2" role="radiogroup" aria-label="Name and picture from">
              {sources.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <Radio name="name-source" checked={me.source === s.id} disabled={p.busy} onChange={() => void p.setNameSource(s.id)} />
                  {s.pfpUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.pfpUrl} alt="" width={28} height={28} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full border-2 border-ink object-cover" />
                  ) : (
                    <GameIcon name="awake" size={22} muted />
                  )}
                  <span className="font-medium">{s.label}</span>
                  <span className="text-xs text-ink/70">{s.id === "x" ? "X" : "Farcaster"}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}
      {p.error && <Note>{p.error}</Note>}
    </div>
  );
}
