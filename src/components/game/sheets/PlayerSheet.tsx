"use client";
/**
 * Public Collector Card sheet opened when tapping any player on the Leaderboard.
 * Reuses `CollectorView` in read-only mode alongside the player’s header, pinned Wordmark,
 * and opt-in public social links (X, Farcaster, Telegram).
 */
import { Sheet, Button } from "../primitives";
import { CollectorView } from "../CollectorView";
import { Tooltip } from "../Tooltip";
import { WordmarkMedallion, wordmarkLabel } from "../WordmarkMedallion";
import { GameIcon } from "../GameIcon";
import { FarcasterArch, TelegramLogo, XLogo } from "../ui/icons";
import { useGame } from "../state";
import { usePlayerCollector } from "../useWordmarks";
import { useMyWallets } from "../useWorld";
import { useOpenUrl } from "../useShare";
import { shortAddress } from "../profile/parts";

export function PlayerSheet({ address }: { address: string }) {
  const g = useGame();
  const mine = useMyWallets();
  const openUrl = useOpenUrl();
  const collector = usePlayerCollector(address);

  const data = collector.data;
  const lower = address.toLowerCase();
  const isMe = mine.has(lower) || (data ? mine.has(data.account.toLowerCase()) : false);
  const displayName = data?.face?.username ? `@${data.face.username}` : shortAddress(address);
  const pfpUrl = data?.face?.pfpUrl ?? null;
  const pinned = data?.pinnedWordmark ?? null;
  const socials = data?.socials ?? {};
  const hasSocials = Boolean(socials.x || socials.farcaster || socials.telegram);

  const openWord = (word: string) => {
    const owned = g.state.words.some((w) => w.word === word);
    g.openSheet(owned ? { kind: "word", word } : { kind: "lookup", word });
  };

  return (
    <Sheet open onClose={g.closeSheet} title="Collector" wide>
      {/* Header: avatar, handle, pinned Wordmark pill, rank / member since, opt-in public socials */}
      <div className="pb-4">
        <div className="flex items-start gap-3">
          {pfpUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={pfpUrl}
              alt=""
              width={60}
              height={60}
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-15 w-15 shrink-0 rounded-full border-[3px] border-ink object-cover"
              style={{ width: 60, height: 60 }}
            />
          ) : (
            <span
              className="flex shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-paper-dark text-ink/70"
              style={{ width: 60, height: 60 }}
            >
              <GameIcon name="awake" size={30} place="badge" />
            </span>
          )}

          <div className="min-w-0 flex-1 leading-tight">
            <div className="flex flex-wrap items-center gap-2">
              <div className="truncate font-display text-xl font-extrabold">{displayName}</div>
              {pinned && (
                <Tooltip label={`Pinned Wordmark: ${wordmarkLabel(pinned.id, pinned.tier)}`} side="bottom">
                  <span className="wm-host inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-ink/20 bg-card py-0.5 pl-1 pr-2.5 text-xs font-medium text-ink">
                    <WordmarkMedallion id={pinned.id} tier={pinned.tier} size="xs" />
                    <span>{wordmarkLabel(pinned.id, pinned.tier)}</span>
                  </span>
                </Tooltip>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink/70">
              <span className="font-mono">{shortAddress(data?.account ?? address)}</span>
              {data?.stats.rank ? <span>· Rank #{data.stats.rank.toLocaleString("en-US")}</span> : null}
              {data?.memberSince ? <span>· {data.memberSince}</span> : null}
            </div>

            {hasSocials && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {socials.x && (
                  <Tooltip label={`@${socials.x} on X`} side="bottom" align="start">
                    <button
                      type="button"
                      onClick={() => void openUrl(`https://x.com/${encodeURIComponent(socials.x!)}`)}
                      aria-label={`Open @${socials.x} on X`}
                      className="press inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-ink/5"
                    >
                      <XLogo weight="bold" size={13} aria-hidden />
                      <span>@{socials.x}</span>
                    </button>
                  </Tooltip>
                )}
                {socials.farcaster && (
                  <Tooltip label={`@${socials.farcaster} on Farcaster`} side="bottom">
                    <button
                      type="button"
                      onClick={() => void openUrl(`https://farcaster.xyz/${encodeURIComponent(socials.farcaster!)}`)}
                      aria-label={`Open @${socials.farcaster} on Farcaster`}
                      className="press inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-ink/5"
                    >
                      <FarcasterArch
                        size={15}
                        className="text-[#855DCD] [[data-theme=night]_&]:text-[#A688EB]"
                      />
                      <span>@{socials.farcaster}</span>
                    </button>
                  </Tooltip>
                )}
                {socials.telegram && (
                  <Tooltip label={`@${socials.telegram} on Telegram`} side="bottom">
                    <button
                      type="button"
                      onClick={() => void openUrl(`https://t.me/${encodeURIComponent(socials.telegram!)}`)}
                      aria-label={`Open @${socials.telegram} on Telegram`}
                      className="press inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-2.5 py-1 text-xs font-medium text-ink hover:bg-ink/5"
                    >
                      <TelegramLogo weight="bold" size={13} aria-hidden />
                      <span>@{socials.telegram}</span>
                    </button>
                  </Tooltip>
                )}
              </div>
            )}
          </div>

          {isMe && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => g.openSheet({ kind: "profile", tab: "collector" })}
              className="shrink-0"
            >
              Edit
            </Button>
          )}
        </div>
      </div>

      <CollectorView
        mode="public"
        data={data}
        loading={collector.isLoading}
        error={collector.isError}
        onOpenWord={openWord}
      />
    </Sheet>
  );
}
