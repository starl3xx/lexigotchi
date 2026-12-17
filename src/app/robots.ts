import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Crawler policy for search engines and AI answer engines (`/robots.txt`).
 * Explicitly allows public pages and AI search crawlers while keeping operator, API, internal
 * workbench, partner pitch, and frame-only token routes out of indexes.
 */
const DISALLOW = [
  "/admin",
  "/admin/",
  "/api/",
  "/tile-lab",
  "/video-lab",
  "/collab",
  "/collab/",
  "/w/",
  "/l/",
  "/e/",
];

const AI_AGENTS = [
  "OAI-SearchBot",
  "GPTBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: DISALLOW },
      ...AI_AGENTS.map((userAgent) => ({ userAgent, allow: "/", disallow: DISALLOW })),
    ],
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/docs/sitemap.xml`],
  };
}
