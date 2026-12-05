import type { Metadata } from "next";

/**
 * The video lab is a workbench for the share video, linked from nowhere: the video test opens it in
 * a headless browser (.github/workflows/video-test.yml). Kept out of search with no link preview,
 * as the tile lab is (`tests/link-titles.test.ts`). The page is a client component, which can
 * export no metadata, so this layout says it. `null` drops what the root layout would hand down.
 */
export const metadata: Metadata = {
  title: "Video lab · Lexigotchi",
  description: "A workbench for the share video.",
  robots: { index: false, follow: false },
  openGraph: null,
  twitter: null,
};

export default function VideoLabLayout({ children }: { children: React.ReactNode }) {
  return children;
}
