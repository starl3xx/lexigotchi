import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  BETA_REWARD_SCENE,
  BETA_REWARD_TOKEN_ID,
  BETA_SNAPSHOT_ISO,
  betaShareText,
  EMPTY_BETA_PROGRESS,
  MAINNET_LAUNCH_DATE,
  summarizeBetaProgress,
  type BetaProgressRecord,
} from "@/lib/betaCampaign";
import { drizzle } from "drizzle-orm/postgres-js";
import { PgDialect } from "drizzle-orm/pg-core";
import { buildBetaProgressUpsert, mergeBetaProgress } from "@/lib/db/betaCampaign";

describe("Dec 22 Opening Night beta campaign rules", () => {
  it("pins the launch date, snapshot cutoff, and gift-only Holidays 2026 cosmetic token", () => {
    expect(MAINNET_LAUNCH_DATE).toBe("2026-12-22");
    expect(BETA_SNAPSHOT_ISO).toBe("2026-12-21T23:59:59Z");
    expect(BETA_REWARD_SCENE).toBe("holidays2026");
    expect(BETA_REWARD_TOKEN_ID).toBe(1001);
  });

  it("summarizes all 7 checklist items accurately and surfaces the partial word-wake hint", () => {
    const empty = summarizeBetaProgress(EMPTY_BETA_PROGRESS);
    expect(empty.totalCount).toBe(7);
    expect(empty.doneCount).toBe(0);
    expect(empty.complete).toBe(false);

    const partial: BetaProgressRecord = {
      ...EMPTY_BETA_PROGRESS,
      verifiedAt: "2026-12-07T12:00:00.000Z",
      verifiedVia: "farcaster",
      openedPackAt: "2026-12-07T12:05:00.000Z",
      spelledWordAt: "2026-12-07T12:10:00.000Z",
      // wokeWordAt still null -> step 4 is not done yet
    };
    const pSum = summarizeBetaProgress(partial);
    expect(pSum.doneCount).toBe(2);
    expect(pSum.complete).toBe(false);
    const wordStep = pSum.steps.find((s) => s.id === "word");
    expect(wordStep?.done).toBe(false);
    expect(wordStep?.detail).toContain("stake and wake");

    const full: BetaProgressRecord = {
      verifiedAt: "2026-12-07T12:00:00.000Z",
      verifiedVia: "x",
      openedPackAt: "2026-12-07T12:01:00.000Z",
      rolledLetterAt: "2026-12-07T12:02:00.000Z",
      spelledWordAt: "2026-12-07T12:03:00.000Z",
      wokeWordAt: "2026-12-07T12:04:00.000Z",
      triedRoomAt: "2026-12-07T12:05:00.000Z",
      triedRoomVia: "shop",
      sharedAt: "2026-12-07T12:06:00.000Z",
      sharedVia: "x",
      shareProof: null,
      reachAt: "2026-12-07T12:07:00.000Z",
      reachVia: "telegram_group",
      completedAt: "2026-12-07T12:07:00.000Z",
    };
    const fSum = summarizeBetaProgress(full);
    expect(fSum.doneCount).toBe(7);
    expect(fSum.complete).toBe(true);
    expect(fSum.steps.find((s) => s.id === "reach")?.detail).toBe("Joined Telegram group");
  });

  it("ratchets progress cleanly on merge and auto-stamps completedAt once all 7 steps are satisfied", () => {
    const a: BetaProgressRecord = {
      ...EMPTY_BETA_PROGRESS,
      verifiedAt: "2026-12-08T01:00:00.000Z",
      verifiedVia: "coinbase",
      openedPackAt: "2026-12-08T02:00:00.000Z",
      rolledLetterAt: "2026-12-08T03:00:00.000Z",
      spelledWordAt: "2026-12-08T04:00:00.000Z",
    };
    const b: BetaProgressRecord = {
      ...EMPTY_BETA_PROGRESS,
      verifiedAt: "2026-12-07T01:00:00.000Z",
      verifiedVia: "farcaster",
      wokeWordAt: "2026-12-09T01:00:00.000Z",
      triedRoomAt: "2026-12-09T02:00:00.000Z",
      triedRoomVia: "letterpress",
      sharedAt: "2026-12-09T03:00:00.000Z",
      sharedVia: "x",
      reachAt: "2026-12-09T04:00:00.000Z",
      reachVia: "email",
    };
    const merged = mergeBetaProgress(a, b);
    expect(merged.verifiedAt).toBe("2026-12-07T01:00:00.000Z"); // earliest timestamp kept
    expect(merged.verifiedVia).toBe("farcaster"); // via matches earliest timestamp
    expect(merged.openedPackAt).toBe("2026-12-08T02:00:00.000Z");
    expect(merged.triedRoomVia).toBe("letterpress");
    // Completion time is derived from the latest step timestamp (not Date.now()), so pre-cutoff merges stay <= cutoff.
    expect(merged.completedAt).toBe("2026-12-09T04:00:00.000Z");
    expect(summarizeBetaProgress(merged).complete).toBe(true);
  });

  it("formats share text following Lexigotchi house copy rules (no em dashes, no banned words)", () => {
    const withWord = betaShareText("crane");
    expect(withWord).toContain("CRANE");
    expect(withWord).toContain("Dec 22");
    expect(withWord).not.toMatch(/—|\byield\b|\bfed\b|\bNFT\b/i);

    const generic = betaShareText(null);
    expect(generic).toContain("Dec 22");
    expect(generic).not.toMatch(/—|\byield\b|\bfed\b|\bNFT\b/i);
  });

  it("serializes beta_campaign_progress upserts via excluded.* with zero raw Date params", () => {
    const fakeDb = drizzle({} as never);
    const query = buildBetaProgressUpsert(fakeDb, 84532, "0xAbCd", {
      ...EMPTY_BETA_PROGRESS,
      verifiedAt: "2026-12-07T12:00:00.000Z",
      verifiedVia: "farcaster",
      openedPackAt: "2026-12-07T12:05:00.000Z",
      completedAt: "2026-12-07T12:10:00.000Z",
    });
    const built = new PgDialect().sqlToQuery(query.getSQL());
    expect(built.sql).toContain("excluded.verified_at");
    expect(built.sql).toContain("excluded.completed_at");
    expect(built.params.some((p) => p instanceof Date)).toBe(false);
  });
});

describe("/api/beta/status and /api/beta/action routes", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects malformed wallet addresses on GET /api/beta/status", async () => {
    const { GET } = await import("@/app/api/beta/status/route");
    const res = await GET(new Request("https://lexigotchi.fun/api/beta/status?address=not-a-wallet"));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("bad_address");
  });

  it("rejects writes with 409 when campaign is closed, and validates bad actions (400) and unauthenticated writes (401) when open", async () => {
    const betaMod = await import("@/lib/betaCampaign");
    const { POST } = await import("@/app/api/beta/action/route");

    vi.spyOn(betaMod, "isBetaCampaignOpen").mockReturnValueOnce(false);
    const closed = await POST(
      new Request("https://lexigotchi.fun/api/beta/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "share_x" }),
      }),
    );
    expect(closed.status).toBe(409);

    vi.spyOn(betaMod, "isBetaCampaignOpen").mockReturnValue(true);
    const bad = await POST(
      new Request("https://lexigotchi.fun/api/beta/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bogus" }),
      }),
    );
    expect(bad.status).toBe(400);

    const unauth = await POST(
      new Request("https://lexigotchi.fun/api/beta/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "share_x", address: "0x1111111111111111111111111111111111111111" }),
      }),
    );
    expect(unauth.status).toBe(401);
  });

  it("accepts JSON-quoted address[] batches in admin validateIntent and encodeIntent for Cosmetics.mintGift", async () => {
    const { CONTRACTS } = await import("@/lib/admin/contracts");
    const { buildIntent, validateIntent, castCommand } = await import("@/lib/admin/tx");
    const { encodeIntent } = await import("@/lib/admin/encode");
    const cosmetics = CONTRACTS.find((c) => c.key === "cosmetics")!;
    const mintGift = cosmetics.fns.find((f) => f.fn === "mintGift")!;
    const batch = JSON.stringify([
      "0x1111111111111111111111111111111111111111",
      "0x2222222222222222222222222222222222222222",
    ]);
    const intent = buildIntent(cosmetics, mintGift, "0x3333333333333333333333333333333333333333", {
      recipients: batch,
      id: String(BETA_REWARD_TOKEN_ID),
    });
    expect(validateIntent(intent)).toEqual([]);
    const encoded = encodeIntent(intent);
    expect(encoded.data).toMatch(/^0x[0-9a-f]+$/);
    expect(castCommand(intent)).toContain("'[0x1111111111111111111111111111111111111111,0x2222222222222222222222222222222222222222]'");
  });
});
