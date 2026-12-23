"use client";
/** More — the full "Do something" directory (the bottom-nav tab that used to dump into Claim). */
import { Button, Pill, SectionTitle } from "../primitives";
import { EnvelopeSimple, TelegramLogo } from "../ui/icons";
import { GameIcon } from "../GameIcon";
import { shopEnabled } from "@/lib/shop/config";
import { BETA_REWARD_NAME, isBetaCampaignOpen, MAINNET_LAUNCH_SHORT } from "@/lib/betaCampaign";
import { useGame } from "../state";
import { useLetterpressStatus } from "../useLetterpress";
import { usePublicProfile } from "../useProfile";
import { useOpenUrl } from "../useShare";
import { DOCS_URL, PRIVACY_URL, TELEGRAM_GROUP_URL, TERMS_URL, X_HANDLE, X_URL } from "@/lib/site";
import { QuickGrid } from "../QuickGrid";
import { ReminderToggle } from "../ReminderToggle";
import { SoundToggle } from "../SoundToggle";

export function MoreScreen() {
  const openUrl = useOpenUrl();
  const { openSheet, nav, state } = useGame();
  const lp = useLetterpressStatus();
  const lpOpen = lp.deployed && Boolean(lp.status?.window.open && !lp.status?.paused);
  const { emailEnabled, telegramEnabled } = usePublicProfile();
  return (
    <div className="space-y-3">
      <h1 className="font-display text-2xl font-extrabold">Do something</h1>
      {state.chainBacked && isBetaCampaignOpen() && (
        <button
          onClick={() => openSheet({ kind: "betaCampaign" })}
          className="cel-sm flex w-full items-center gap-3 rounded-2xl bg-wash-gold p-3 text-left press"
        >
          <span className="press-icon inline-flex shrink-0">
            <GameIcon name="gift" size={26} place="tile" surface="light" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-extrabold">Opening Night · {MAINNET_LAUNCH_SHORT}</span>
              <Pill tone="gold">Free face</Pill>
            </span>
            <span className="block text-xs text-ink/70">
              Finish 7 beta steps to earn the limited {BETA_REWARD_NAME} card face on Base mainnet
            </span>
          </span>
        </button>
      )}
      <QuickGrid extended />
      {/* The Shop (decisions.md #22, #55): a screen of its own, and no entry while SHOP_ENABLED is off. */}
      {state.chainBacked && shopEnabled() && (
        <button onClick={() => nav("shop")} className="cel-sm flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left press">
          <span className="press-icon inline-flex shrink-0">
            <GameIcon name="shop" size={26} place="tile" />
          </span>
          <span>
            <span className="block font-display text-sm font-extrabold">Shop</span>
            <span className="block text-xs text-ink/70">Card faces and accessories for your words’ cards</span>
          </span>
        </button>
      )}
      <button onClick={() => nav("letterpress")} className="cel-sm flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left press">
        <span className="press-icon inline-flex shrink-0">
          <GameIcon name="letterpress" size={26} place="tile" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-extrabold">Letterpress</span>
            <Pill tone={lpOpen ? "teal" : "gold"}>
              {lp.deployed ? (lpOpen ? "Open" : lp.status?.paused ? "Paused" : "Weekends") : "Coming soon"}
            </Pill>
          </span>
          <span className="block text-xs text-ink/70">Press 5 extra lowercase letters into a rare Grail</span>
        </span>
      </button>
      <ReminderToggle />
      <SoundToggle />
      {/* Email reminders live in the profile; this makes them findable where the other reminders are. */}
      {emailEnabled && (
        <div className="cel rounded-2xl bg-card p-4">
          <div className="flex items-center gap-2 font-display font-extrabold">
            <EnvelopeSimple weight="bold" /> Email reminders
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink/70">
            Before a word falls asleep, when your daily letter is ready, when something of yours sells, and when your
            words win the jackpot or a share of the bounty. Each one as it happens, or one email a week. Your email is
            never shown to anyone.
          </p>
          <Button size="sm" variant="ghost" className="mt-3" onClick={() => openSheet({ kind: "profile", focus: "reminders" })}>
            Set up in your profile
          </Button>
        </div>
      )}
      {/* Telegram reminders live in the profile too: the same pointer as email's, plus the player group link. */}
      {(telegramEnabled || TELEGRAM_GROUP_URL) && (
        <div className="cel rounded-2xl bg-card p-4">
          <div className="flex items-center gap-2 font-display font-extrabold">
            <TelegramLogo weight="bold" /> {telegramEnabled ? "Telegram reminders & group" : "Players’ Telegram group"}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink/70">
            {telegramEnabled
              ? "Get reminders from the Lexigotchi bot in Telegram, and join the player group for letter trades, drops, and weekend Letterpress updates."
              : "Join the player group for letter trades, word shares, drops, and weekend Letterpress updates."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {TELEGRAM_GROUP_URL && (
              <Button size="sm" variant="teal" onClick={() => void openUrl(TELEGRAM_GROUP_URL)}>
                Join player group ↗
              </Button>
            )}
            {telegramEnabled && (
              <Button size="sm" variant="ghost" onClick={() => openSheet({ kind: "profile", focus: "reminders" })}>
                Set up reminders
              </Button>
            )}
          </div>
        </div>
      )}
      <SectionTitle>About</SectionTitle>
      <p className="text-xs text-ink/70">
        Raise your letters. Spell your words. Own the dictionary. A word-pet game on Base.
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <button onClick={() => void openUrl(DOCS_URL)} className="text-xs font-medium text-ink/70 underline">
          How to play: read the docs ↗
        </button>
        <button onClick={() => void openUrl(X_URL)} className="text-xs font-medium text-ink/70 underline">
          Follow @{X_HANDLE} on X ↗
        </button>
        {TELEGRAM_GROUP_URL && (
          <button onClick={() => void openUrl(TELEGRAM_GROUP_URL)} className="text-xs font-medium text-ink/70 underline">
            Join Telegram group ↗
          </button>
        )}
        <button onClick={() => void openUrl(TERMS_URL)} className="text-xs font-medium text-ink/70 underline">
          Terms of Service ↗
        </button>
        <button onClick={() => void openUrl(PRIVACY_URL)} className="text-xs font-medium text-ink/70 underline">
          Privacy Policy ↗
        </button>
      </div>
    </div>
  );
}
