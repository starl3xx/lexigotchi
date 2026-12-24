import { afterEach, describe, expect, it, vi } from "vitest";
import { detectNewerBuild, normalizeBuildId } from "@/lib/appVersion";
import { GET } from "@/app/api/version/route";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("app version detection", () => {
  it("normalizes valid build IDs and rejects empty or oversized values", () => {
    expect(normalizeBuildId("  dpl_abc123  ")).toBe("dpl_abc123");
    expect(normalizeBuildId("")).toBe("");
    expect(normalizeBuildId(null)).toBe("");
    expect(normalizeBuildId("a".repeat(200))).toBe("");
  });

  it("detects a newer build only when both IDs are non-empty, different, and not dismissed", () => {
    expect(detectNewerBuild("", "dpl_new")).toBeNull();
    expect(detectNewerBuild("dpl_old", "")).toBeNull();
    expect(detectNewerBuild("dpl_same", "dpl_same")).toBeNull();
    expect(detectNewerBuild("dpl_old", "dpl_new")).toBe("dpl_new");
    expect(detectNewerBuild("dpl_old", "dpl_new", "dpl_new")).toBeNull();
    // A subsequent deploy after the dismissed one surfaces again.
    expect(detectNewerBuild("dpl_old", "dpl_newer", "dpl_new")).toBe("dpl_newer");
  });

  it("GET /api/version returns buildId with Cache-Control: no-store", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "dpl_test_42");
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = (await res.json()) as { buildId: string };
    expect(body).toEqual({ buildId: "dpl_test_42" });
  });
});
