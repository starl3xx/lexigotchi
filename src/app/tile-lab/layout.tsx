import type { Metadata } from "next";

/**
 * The tile lab is a workbench for the letter rig, linked from nowhere. It is kept out of search and
 * gives no link preview (the share picture audit, 2A): it carried the landing page's title and the
 * game's picture, as any page does that says nothing of its own. The page is a client component,
 * which can export no metadata, so this layout says it. `null` drops what the root layout would
 * hand down.
 */
export const metadata: Metadata = {
  title: "Tile lab · Lexigotchi",
  description: "A workbench for the letter characters.",
  robots: { index: false, follow: false },
  openGraph: null,
  twitter: null,
};

export default function TileLabLayout({ children }: { children: React.ReactNode }) {
  return children;
}
