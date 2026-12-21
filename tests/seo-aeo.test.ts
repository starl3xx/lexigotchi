import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import { buildLlmsTxt, landingFaqItems, landingJsonLd, safeJsonLd, wordShareDescription } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { CLAIMABLE, FREE_DAILIES, FREE_PACK, WORDS } from "@/lib/howItWorks";

describe("SEO & AEO foundation", () => {
  it("robots.ts allows search & AI answer engines and blocks private/utility routes", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules : [r.rules];
    const agents = rules.flatMap((rule) => (Array.isArray(rule.userAgent) ? rule.userAgent : [rule.userAgent]));

    expect(agents).toContain("*");
    expect(agents).toContain("OAI-SearchBot");
    expect(agents).toContain("GPTBot");
    expect(agents).toContain("ClaudeBot");
    expect(agents).toContain("PerplexityBot");
    expect(agents).toContain("Google-Extended");

    for (const rule of rules) {
      expect(rule.allow).toBe("/");
      expect(rule.disallow).toEqual(
        expect.arrayContaining(["/admin", "/api/", "/tile-lab", "/video-lab", "/collab", "/w/", "/l/", "/e/"]),
      );
    }

    expect(r.sitemap).toEqual([`${SITE_URL}/sitemap.xml`, `${SITE_URL}/docs/sitemap.xml`]);
  });

  it("serves a derived, house-copy-clean /llms.txt", async () => {
    const res = getLlmsTxt();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const body = await res.text();
    expect(body).toBe(buildLlmsTxt());
    expect(body).toContain("# Lexigotchi");
    expect(body).toContain(`${WORDS} five-letter words`);
    expect(body).toContain(`${CLAIMABLE} claimable at launch`);
    expect(body).toContain(`pack of ${FREE_PACK} letters plus ${FREE_DAILIES} free daily letters`);
    expect(body).toContain(`${SITE_URL}/play`);
    expect(body).toContain("/docs/llms.txt");
    // House copy checks: no em dashes, no banned terms
    expect(body).not.toContain("—");
    expect(body).not.toMatch(/\b(NFT|yield|fed|snack)\b/i);
  });

  it("emits valid Organization, WebSite, VideoGame, and FAQPage JSON-LD and escapes tags safely", () => {
    const ld = landingJsonLd({ xOn: true });
    expect(ld["@context"]).toBe("https://schema.org");
    const types = ld["@graph"].flatMap((n) => (Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]]));
    expect(types).toEqual(expect.arrayContaining(["Organization", "WebSite", "VideoGame", "WebApplication", "FAQPage"]));

    const faqNode = ld["@graph"].find((n) => n["@type"] === "FAQPage") as { mainEntity: unknown[] };
    expect(faqNode.mainEntity).toHaveLength(landingFaqItems({ xOn: true }).length);

    const escaped = safeJsonLd({ text: "</script><img src=x>" });
    expect(escaped).not.toContain("</script>");
    expect(escaped).toContain("\\u003c/script\\u003e");
  });

  it("builds word-specific descriptions only for currently claimed dictionary words", () => {
    expect(wordShareDescription({ word: "CRANE", isDictWord: true, claimed: true, cardNumber: 12, tier: "Common" })).toBe(
      "CRANE is one-of-one Common word card #12 in Lexigotchi, a word-pet game on Base.",
    );
    // Dissolved word still has a historical cardNumber, but claimed=false must keep the generic copy.
    expect(wordShareDescription({ word: "CRANE", isDictWord: true, claimed: false, cardNumber: 12, tier: "Common" })).toBe(
      "Lexigotchi is a word-pet game on Base. Collect letters, raise them, and spell words only you can own.",
    );
    expect(wordShareDescription({ word: "CRANE", isDictWord: true, claimed: false, cardNumber: null, tier: "Common" })).toBe(
      "Lexigotchi is a word-pet game on Base. Collect letters, raise them, and spell words only you can own.",
    );
    expect(wordShareDescription({ word: "HEYOO", isDictWord: false, claimed: false, cardNumber: null, tier: null })).toBe(
      "Lexigotchi is a word-pet game on Base. Collect letters, raise them, and spell words only you can own.",
    );
  });
});
