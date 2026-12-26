"use client";
/**
 * Your profile, opened from the picture in the header (decisions.md #68).
 *
 * Organized into two clean tabs under the compact `You` header:
 *   - Collector   stats strip, Top 2 motion-responsive Word Cards, and your 20 Wordmarks shelf
 *   - Settings    Accounts (including public social link toggles), Wallets, Reminders, This device
 *
 * A deep link with `focus` ("reminders", "wallets", "move") opens straight to Settings and brings
 * that part into view; "move" also opens the Move panel (Wallets).
 */
import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { Button, Segmented, Sheet } from "../primitives";
import { LinkSimple, ShareNetwork, Wallet } from "../ui/icons";
import { useGame } from "../state";
import { CollectorView } from "../CollectorView";
import { usePlayerCollector, useWordmarkPrefs } from "../useWordmarks";
import { You } from "../profile/You";
import { InviteCard } from "../profile/InviteCard";
import { Accounts } from "../profile/Accounts";
import { Wallets } from "../profile/Wallets";
import { Reminders } from "../profile/Reminders";
import { ThisDevice } from "../profile/ThisDevice";
import type { ShowcaseSlots, WordmarkId } from "@/lib/wordmarks";

type ProfileTab = "collector" | "settings";

export function ProfileSheet() {
  const g = useGame();
  const { address } = useAccount();
  const sheet = g.state.sheet?.kind === "profile" ? g.state.sheet : null;
  const focus = sheet?.focus;
  const requestedTab: ProfileTab | undefined = focus ? "settings" : sheet?.tab;

  const [tab, setTab] = useState<ProfileTab>(requestedTab ?? "collector");
  const [inviteOpen, setInviteOpen] = useState(false);

  // Honor deep links (e.g. "reminders", "wallets", "move") whenever focus or explicit tab changes.
  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab]);

  // Bring the part a link named into view once Settings has laid out.
  useEffect(() => {
    if (!focus || tab !== "settings") return;
    const t = setTimeout(
      () =>
        document
          .getElementById(focus === "reminders" ? "profile-reminders" : "profile-wallets")
          ?.scrollIntoView({ block: "start", behavior: "smooth" }),
      120,
    );
    return () => clearTimeout(t);
  }, [focus, tab]);

  const collector = usePlayerCollector(address);
  const wmPrefs = useWordmarkPrefs({ loadPrefs: false });
  const inviteSlug =
    collector.data?.socials.x ??
    collector.data?.socials.farcaster ??
    collector.data?.account ??
    address ??
    null;
  const townCrier = collector.data?.wordmarks.find((w) => w.id === "town-crier") ?? null;

  const handlePin = async (id: WordmarkId | null, opts?: { allowWalletPrompt?: boolean }) => {
    const ok = await wmPrefs.pinWordmark(id, opts);
    if (ok) {
      await collector.refetch();
      g.toast(id ? "Pinned to your profile" : "Wordmark unpinned", "good");
    }
  };

  const handleSaveShowcase = async (
    slots: ShowcaseSlots,
    opts?: { allowWalletPrompt?: boolean },
  ): Promise<boolean> => {
    const ok = await wmPrefs.saveShowcase(slots, opts);
    if (ok) {
      await collector.refetch();
      const count = slots.filter(Boolean).length;
      g.toast(count > 0 ? "Showcase updated" : "Showcase cleared", "good");
    }
    return ok;
  };

  return (
    <Sheet open onClose={g.closeSheet} title="Your profile" wide>
      <You pinned={collector.data?.pinnedWordmark ?? null} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <Segmented<ProfileTab>
            value={tab}
            onChange={setTab}
            options={[
              { value: "collector", label: "Collector" },
              { value: "settings", label: "Settings" },
            ]}
          />
        </div>
        {tab === "collector" && collector.data && (
          <div className="flex items-center gap-2">
            {inviteSlug && (
              <Button
                size="sm"
                variant={inviteOpen ? "teal" : "ghost"}
                onClick={() => setInviteOpen((v) => !v)}
                aria-expanded={inviteOpen}
              >
                <LinkSimple weight="bold" size={14} aria-hidden />
                Invite
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => g.openSheet({ kind: "shareCard" })}
              aria-label="Open Collector Share Card Studio"
            >
              <ShareNetwork weight="bold" size={14} aria-hidden />
              Share card
            </Button>
          </div>
        )}
      </div>

      {tab === "collector" && inviteOpen && inviteSlug && (
        <InviteCard slug={inviteSlug} townCrier={townCrier} />
      )}

      {tab === "collector" ? (
        <CollectorView
          mode="owner"
          data={collector.data}
          loading={collector.isLoading}
          error={collector.isError}
          onPin={(id, opts) => void handlePin(id, opts)}
          onSaveShowcase={handleSaveShowcase}
          pinBusy={wmPrefs.saving}
          pinError={wmPrefs.pinError}
          showcaseError={wmPrefs.showcaseError}
          needsWalletSignIn={wmPrefs.needsWalletSignIn}
          onOpenWord={(word) => g.openSheet({ kind: "word", word })}
          onSpellCta={() => g.nav("claim")}
        />
      ) : (
        <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">
          <div className="min-w-0">
            <Accounts />
            <Wallets />
          </div>
          <div className="min-w-0">
            <Reminders />
            <ThisDevice />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => g.openSheet({ kind: "balance" })}
        className="mx-auto mt-5 flex items-center gap-1.5 text-sm font-medium text-ink/70 underline"
      >
        <Wallet weight="bold" /> Your $WORD
      </button>
    </Sheet>
  );
}
