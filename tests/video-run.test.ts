/**
 * The X post's video run (decisions.md #132; lib/videoRun, .github/workflows/reveal-video.yml):
 * which run the X job trusts, how it reads the file, and what the workflow may never do.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isMp4, readVideoRun, startVideoRun, videoFileName, videoRunTitle } from "@/lib/videoRun";

const API = "https://api.github.com/repos/starl3xx/lexigotchi";
const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 1, 2, 3]).buffer;
const DAY = 20_793;

const run = (over: Record<string, unknown> = {}) => ({
  id: 5,
  display_title: videoRunTitle(DAY),
  event: "workflow_dispatch",
  head_branch: "main",
  status: "completed",
  conclusion: "success",
  created_at: "2026-12-06T00:06:00Z",
  path: ".github/workflows/reveal-video.yml",
  repository: { id: 1 },
  head_repository: { id: 1 },
  ...over,
});

interface Call {
  url: string;
  init?: RequestInit;
}

/** GitHub and the file's host, answering from the given runs and artifacts. */
function github(runs: object[], artifacts: object[] = [{ id: 9, name: videoFileName(DAY), size_in_bytes: MP4.byteLength, expired: false }], file: ArrayBuffer = MP4) {
  const calls: Call[] = [];
  const f = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.startsWith(`${API}/actions/workflows/reveal-video.yml/runs`)) return Response.json({ workflow_runs: runs });
    if (u.startsWith(`${API}/actions/runs/`)) return Response.json({ artifacts });
    if (u.startsWith(`${API}/actions/artifacts/`)) return new Response(null, { status: 302, headers: { location: "https://blob.example/signed?sig=1" } });
    if (u.startsWith("https://blob.example/")) return new Response(file);
    if (u.endsWith("/dispatches")) return Response.json({ workflow_run_id: 77, run_url: "", html_url: "" });
    throw new Error(`unexpected fetch ${u}`);
  }) as typeof fetch;
  return { f, calls };
}

beforeEach(() => vi.stubEnv("GITHUB_VIDEO_TOKEN", "gh-test-token"));

describe("starting the run", () => {
  it("dispatches the workflow on main with the day's inputs, and gives back the run's id", async () => {
    const { f, calls } = github([]);
    expect(await startVideoRun({ word: "crane", day: DAY, tier: "Rare", gild: 3 }, f)).toBe(77);
    expect(calls[0].url).toBe(`${API}/actions/workflows/reveal-video.yml/dispatches`);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ ref: "main", inputs: { word: "crane", day: String(DAY), tier: "Rare", gild: "3" }, return_run_details: true });
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer gh-test-token");
  });

  it("throws on GitHub's refusal, with GitHub's message and never the token", async () => {
    const f = (async () => Response.json({ message: "Resource not accessible by personal access token" }, { status: 403 })) as unknown as typeof fetch;
    const err = await startVideoRun({ word: "crane", day: DAY, tier: "Rare", gild: 0 }, f).catch((e: Error) => e);
    expect(String(err)).toContain("GitHub 403: Resource not accessible");
    expect(String(err)).not.toContain("gh-test-token");
  });
});

describe("reading the run", () => {
  it("fetches the dispatched run's MP4, the file's address without the token", async () => {
    const { f, calls } = github([run()]);
    const got = await readVideoRun(DAY, f);
    expect(got.state).toBe("ready");
    expect(got.state === "ready" && new Uint8Array(got.bytes)).toEqual(new Uint8Array(MP4));
    const file = calls.find((c) => c.url.startsWith("https://blob.example/"))!;
    expect(file.init?.headers).toBeUndefined(); // the signed address is another host's
    expect(calls.find((c) => c.url.includes("/actions/artifacts/"))?.init?.redirect).toBe("manual");
  });

  it("trusts only a dispatch on main in this repository, titled with the day", async () => {
    for (const other of [
      run({ event: "pull_request" }),
      run({ head_branch: "feat/evil" }),
      run({ head_repository: { id: 2 } }), // a fork
      run({ display_title: videoRunTitle(DAY - 1) }),
      run({ path: ".github/workflows/video-test.yml" }),
    ]) {
      const { f, calls } = github([other]);
      expect(await readVideoRun(DAY, f)).toEqual({ state: "waiting", why: "no run yet" });
      expect(calls.some((c) => c.url.includes("/artifacts"))).toBe(false);
    }
  });

  it("takes the newest of the day's runs", async () => {
    const { f, calls } = github([run({ id: 4, created_at: "2026-12-06T00:05:00Z", conclusion: "failure" }), run({ id: 6, created_at: "2026-12-06T00:09:00Z" })]);
    expect((await readVideoRun(DAY, f)).state).toBe("ready");
    expect(calls.some((c) => c.url.includes("/actions/runs/6/artifacts"))).toBe(true);
  });

  it("waits while the run is under way, or when GitHub can't be read", async () => {
    expect(await readVideoRun(DAY, github([run({ status: "in_progress", conclusion: null })]).f)).toEqual({ state: "waiting", why: "the run is in_progress" });
    const down = (async () => new Response("", { status: 502 })) as unknown as typeof fetch;
    expect((await readVideoRun(DAY, down)).state).toBe("waiting");
  });

  it("fails when the run ended badly, kept no video, or kept something that isn't an MP4", async () => {
    expect(await readVideoRun(DAY, github([run({ conclusion: "failure" })]).f)).toEqual({ state: "failed", why: 'the run ended "failure"' });
    expect(await readVideoRun(DAY, github([run()], []).f)).toEqual({ state: "failed", why: "the run kept no video" });
    expect(await readVideoRun(DAY, github([run()], [{ id: 9, name: videoFileName(DAY), size_in_bytes: 4, expired: true }]).f)).toEqual({ state: "failed", why: "the run kept no video" });
    const zip = new Uint8Array([80, 75, 3, 4, 20, 0, 0, 0, 8, 0, 0, 0]).buffer;
    expect((await readVideoRun(DAY, github([run()], undefined, zip).f)).state).toBe("failed");
  });

  it("knows an MP4 by its ftyp box", () => {
    expect(isMp4(MP4)).toBe(true);
    expect(isMp4(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]).buffer)).toBe(false);
    expect(isMp4(new Uint8Array([0, 0]).buffer)).toBe(false);
  });
});

describe("the workflow", () => {
  const yml = readFileSync(".github/workflows/reveal-video.yml", "utf8");

  it("runs only by dispatch, titled with the day, as the X job looks for it", () => {
    const on = yml.slice(yml.indexOf("\non:"), yml.indexOf("\npermissions:"));
    expect(on).toContain("workflow_dispatch:");
    expect(on).not.toMatch(/pull_request|schedule|push:|workflow_run/);
    expect(yml).toContain(`run-name: ${videoRunTitle(0).replace("0", "${{ inputs.day }}")}`);
    expect(yml).toContain(`reveal-day-$DAY.mp4`);
    expect(videoFileName(DAY)).toBe(`reveal-day-${DAY}.mp4`);
  });

  it("holds no secret, writes nothing, and keeps the one file unzipped", () => {
    expect(yml).not.toMatch(/secrets\./);
    expect(yml).toMatch(/permissions:\n {2}contents: read\n/);
    expect(yml).toContain("persist-credentials: false");
    expect(yml).toContain("archive: false");
  });

  it("never puts an input straight into a shell line: the inputs reach the shell as environment variables", () => {
    const lines = yml.split("\n");
    const shell: string[] = [];
    lines.forEach((l, i) => {
      const m = /^(\s+)(?:- )?run: ?(.*)$/.exec(l);
      if (!m) return;
      if (m[2] !== "|") return void shell.push(m[2]);
      for (const next of lines.slice(i + 1)) {
        if (next.trim() && next.search(/\S/) <= m[1].length) break;
        shell.push(next);
      }
    });
    expect(shell.length).toBeGreaterThan(5);
    for (const l of shell) expect(l).not.toContain("${{");
  });

  it("makes the X post's video: whole reads, the job's tier and stage, from the live site", () => {
    expect(yml).toContain('video-lab?w=$WORD&x=1&tier=$TIER&gild=$GILD');
    expect(yml).toContain("SITE: https://lexigotchi.fun");
  });
});
