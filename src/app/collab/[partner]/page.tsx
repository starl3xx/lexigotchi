import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollabPage } from "@/components/landing/CollabPage";
import { pitchOf } from "@/components/landing/collabPitches";
import { loadPitchAvailability } from "@/lib/admin/dictionaryPlanServer";
import { SITE_CARD_IMAGE } from "@/lib/site";

/**
 * A company's own collab pitch (components/landing/CollabPage; decisions.md, "The collab pitch
 * page"): a page the owner sends to that company. It is not for search: nothing links here, and it
 * asks to be left out of every index, because its card is drawn in a real company's colors as an
 * illustration. For the same reason its title, its description, and its share picture (the site's
 * own) never name the company, and it gives no canonical address (the address names it).
 *
 * Only the entries of components/landing/collabPitches are pages: any other address is not found.
 * Dynamic so live founding-slot counts come straight from Postgres
 * (`app_values`) on every request without committing partner deals into this public repo. No held
 * word is ever passed to the page (decisions.md #97): its props reach the browser.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Collab sets on Lexigotchi",
  description: "Five words from the dictionary, on cards in your colors, with your mark on every one.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Collab sets on Lexigotchi",
    description: "Five words from the dictionary, on cards in your colors, with your mark on every one.",
    siteName: "Lexigotchi",
    images: [SITE_CARD_IMAGE],
  },
};

export default async function CollabPitch({ params }: { params: Promise<{ partner: string }> }) {
  const pitch = pitchOf((await params).partner);
  if (!pitch) notFound();
  const availability = await loadPitchAvailability();
  return <CollabPage pitch={pitch} availability={availability} />;
}
