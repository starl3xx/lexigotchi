/**
 * The game's side of decisions.md #119: the free wake's voucher is asked with the player's Farcaster
 * sign-in and profile session (`openPostJson`), or a Farcaster identity could never count, and a
 * refusal that the player can fix is said in words, once.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { snackRefusalLine } from "@/components/game/snackRefusal";

describe("snackRefusalLine", () => {
  it("points a player with no linked account to the profile", () => {
    for (const code of ["verification_required", "farcaster_wallet_unverified"]) {
      expect(snackRefusalLine(code)).toMatch(/linked account or a Coinbase-verified wallet\. Open your profile/);
    }
    expect(snackRefusalLine("x_too_young")).toMatch(/90 days old/);
  });

  it("never says the player isn't verified when it couldn't check", () => {
    expect(snackRefusalLine("verification_unavailable")).toMatch(/^Can’t check/);
  });

  it("says nothing when the wake is simply paid", () => {
    for (const code of ["used_today", "no_free_snack", "try_again", "rate_limited", "not_deployed", undefined]) {
      expect(snackRefusalLine(code)).toBeNull();
    }
  });
});

describe("the game asks for the voucher with its sign-ins", () => {
  it("posts /api/care/free-snack through openPostJson, never a plain fetch", () => {
    const src = readFileSync("src/components/game/ChainGameProvider.tsx", "utf8");
    expect(src).toMatch(/openPostJson<[^>]*>\("\/api\/care\/free-snack"/);
    expect(src).not.toMatch(/fetch\("\/api\/care\/free-snack"/);
  });
});
