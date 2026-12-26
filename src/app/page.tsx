import type { Metadata } from "next";
import { CountPage } from "@/components/CountPage";
import { SawHome } from "@/components/landing/SawHome";
import { LandingPage } from "@/components/landing/LandingPage";
import { miniAppEmbed, frameEmbed, BASE_APP_ID } from "@/lib/site";
import { xEnabled } from "@/lib/profile/x";
import { emailEnabled } from "@/lib/notify/email";
import { landingExamples } from "@/lib/sets/landingExamples";
import { landingOffer } from "@/lib/sets/landingOffer";
import { landingStats } from "@/lib/onchain/landingStats";
import { isSuiteDeployed } from "@/lib/onchain/addresses";
import { readWordAvailabilityBatch } from "@/lib/wordAvailabilityServer";

/**
 * The front door on the open web. The game itself stays at `/play`, which is also the mini app's
 * `homeUrl` and launch URL (src/lib/site.ts), so Farcaster and Base App hosts never open this page.
 *
 * `/` used to redirect to `/play`, so a shared root link picked up the game's launch card. The
 * same `fc:miniapp` / `fc:frame` / `base:app_id` tags are emitted here so that keeps working.
 */
export const metadata: Metadata = {
  // The guide's page title and share description (docs/messaging.md, decisions.md #24).
  title: "Lexigotchi: a word-pet game on Base",
  description: "Collect letters, raise them, and spell words only you can own.",
  alternates: { canonical: "/" },
  other: {
    "fc:miniapp": JSON.stringify(miniAppEmbed),
    "fc:frame": JSON.stringify(frameEmbed),
    "base:app_id": BASE_APP_ID,
  },
};

/**
 * Made again at most once a minute: its example words are words the game offers (decisions.md
 * #111), read on the server and kept a minute (`landingExamples`), so a set's release or a word held
 * back reaches the front page within two minutes, and a visit never reads the sets itself.
 */
export const revalidate = 60;

export default async function Home() {
  // Read on the server, so the page offers X and email only while the game can use them, and live
  // onchain activity numbers stay fresh on the same 60-second cadence without shipping wallet code.
  const [examples, stats, offer] = await Promise.all([landingExamples(), landingStats().catch(() => null), landingOffer().catch(() => null)]);
  const liveAvailability = isSuiteDeployed();
  const availability = liveAvailability && examples ? await readWordAvailabilityBatch([examples.lead, ...examples.quick]).catch(() => null) : null;
  return (
    <>
      <CountPage page="/" />
      <SawHome />
      <LandingPage
        xOn={xEnabled()}
        emailOn={emailEnabled()}
        examples={examples}
        stats={stats}
        offer={offer}
        liveAvailability={liveAvailability}
        availability={availability}
      />
    </>
  );
}
