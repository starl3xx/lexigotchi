import type { Metadata } from "next";
import { miniAppEmbed, frameEmbed, BASE_APP_ID, PRELAUNCH, SITE_CARD_IMAGE } from "@/lib/site";

const TITLE = PRELAUNCH ? "Lexigotchi · Coming soon" : "Play Lexigotchi";
const DESCRIPTION = "A word-pet game on Base. Collect letters, raise them, and spell words only you can own.";

/** The mini-app entry. Carries the `fc:miniapp` (+ legacy `fc:frame`) embed so a shared /play link
 *  renders a launchable Lexigotchi card in Farcaster clients. Renders full-bleed (no header/footer chrome).
 *
 *  **Its link says it is the game**, with its own title and its own address (the share picture
 *  audit, 2A): it carried the landing page's ("Lexigotchi: a word-pet game on Base", the site's
 *  root), because a page that gives no `openGraph` of its own takes the root layout's whole. A
 *  page's `openGraph` REPLACES the layout's, so the site's name and its link picture are named
 *  again here. */
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/play" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/play", siteName: "Lexigotchi", images: [SITE_CARD_IMAGE] },
  other: {
    "fc:miniapp": JSON.stringify(miniAppEmbed),
    "fc:frame": JSON.stringify(frameEmbed),
    "base:app_id": BASE_APP_ID,
  },
};

export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return children;
}
