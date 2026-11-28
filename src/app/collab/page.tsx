import type { Metadata } from "next";
import { CollabPage } from "@/components/landing/CollabPage";

/**
 * The collab pitch (components/landing/CollabPage; decisions.md, "The collab pitch page"): a page
 * the owner sends to a possible partner. It is not for search: nothing links here, and it asks to
 * be left out of every index, because its card is drawn in a real company's colors as an
 * illustration. For the same reason its title, its description, and its share picture (the site's
 * own, from the root layout) never name that company.
 */
export const metadata: Metadata = {
  title: "Collab sets on Lexigotchi",
  description: "Five words from the dictionary, on cards in your colors, with your mark on every one.",
  alternates: { canonical: "/collab" },
  robots: { index: false, follow: false },
  openGraph: {
    title: "Collab sets on Lexigotchi",
    description: "Five words from the dictionary, on cards in your colors, with your mark on every one.",
    url: "/collab",
    siteName: "Lexigotchi",
    images: [{ url: "/embed-image", width: 1200, height: 800, alt: "Lexigotchi" }],
  },
};

export default function Collab() {
  return <CollabPage />;
}
