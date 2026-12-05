/**
 * The X post's video, made on GitHub Actions (decisions.md #132; .github/workflows/reveal-video.yml).
 * The share video is made in a browser (WebGL and WebCodecs), so a Vercel function can't make it,
 * and a runner's headless Chrome can (decisions.md #131). The X job (/api/cron/x-posts) starts a
 * run after the daily reveal, then reads it at its next runs until the MP4 is there.
 *
 * - **The token is `GITHUB_VIDEO_TOKEN`,** set in Vercel for Production only: a fine-grained token
 *   for this repository alone, with Actions read and write (start the run, read its file). Without
 *   it `videoRunsConfigured()` is false, and the post goes out with its picture, as before. The
 *   runner itself holds no secret.
 * - **Only a run the dispatch made is trusted:** a run of this workflow, started by
 *   `workflow_dispatch` (which needs a token that can write) on main in this repository, whose
 *   title names the day. Never an artifact found by its name alone: a pull request's run can
 *   upload one of any name, and what it holds would go on X.
 * - **The file is one MP4, not zipped** (upload-artifact's `archive: false`): its bytes are checked
 *   for an MP4's `ftyp` box and a sane size before anything is done with them.
 * - **A failed read is "waiting", never "failed":** the X job gives up only at its own deadline,
 *   or when the run itself says it ended without a video.
 */

const REPO = "starl3xx/lexigotchi";
const WORKFLOW = "reveal-video.yml";
const API = `https://api.github.com/repos/${REPO}`;
/** How long one call to GitHub may take, and the file's download. */
const CALL_MS = 15_000;
const FILE_MS = 30_000;
/** A six-second 1080p video is about 6 MB; anything far past that isn't the video. */
const MAX_BYTES = 40_000_000;

type Fetch = typeof fetch;

/** The run's title (the workflow's `run-name`): the X job knows its run by it. */
export const videoRunTitle = (day: number) => `Reveal video, day ${day}`;
/** The MP4's name, which is the artifact's name too (`archive: false`). */
export const videoFileName = (day: number) => `reveal-day-${day}.mp4`;

export function videoRunsConfigured(): boolean {
  return Boolean(process.env.GITHUB_VIDEO_TOKEN);
}

function headers(): Record<string, string> {
  return { Authorization: `Bearer ${process.env.GITHUB_VIDEO_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
}

async function gh<T>(path: string, f: Fetch, init: { method?: "GET" | "POST"; body?: unknown } = {}): Promise<{ status: number; body: T | null }> {
  const res = await f(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: { ...headers(), ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(CALL_MS),
  });
  // GitHub's own message only, never the token
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${String(((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? res.statusText).slice(0, 160)}`);
  return { status: res.status, body: res.status === 204 ? null : ((await res.json()) as T) };
}

export interface VideoRunInputs {
  /** The revealed word, lowercase (never a held-back day's: the run's inputs are public). */
  word: string;
  day: number;
  /** The tier and the stage the X job read whole, which the letters wear. */
  tier: string;
  gild: number;
}

/** Starts the day's run on main. Returns the run's id when GitHub says it. Throws when GitHub refused. */
export async function startVideoRun(inputs: VideoRunInputs, f: Fetch = fetch): Promise<number | null> {
  const { body } = await gh<{ workflow_run_id?: number }>(`/actions/workflows/${WORKFLOW}/dispatches`, f, {
    method: "POST",
    body: { ref: "main", inputs: { word: inputs.word, day: String(inputs.day), tier: inputs.tier, gild: String(inputs.gild) }, return_run_details: true },
  });
  return body?.workflow_run_id ?? null;
}

interface Run {
  id: number;
  display_title: string;
  event: string;
  head_branch: string | null;
  status: string | null;
  conclusion: string | null;
  created_at: string;
  path?: string;
  repository?: { id: number };
  head_repository?: { id: number } | null;
}

interface Artifact {
  id: number;
  name: string;
  size_in_bytes: number;
  expired: boolean;
}

export type VideoRun = { state: "waiting"; why: string } | { state: "failed"; why: string } | { state: "ready"; bytes: ArrayBuffer };

/** An MP4 opens with a box whose type, at bytes 4 to 8, is "ftyp". */
export function isMp4(bytes: ArrayBuffer): boolean {
  const b = new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength));
  return b.length >= 12 && String.fromCharCode(...b.subarray(4, 8)) === "ftyp";
}

/** The day's run: still waiting (or couldn't be read), failed (it ended without a video), or its MP4. */
export async function readVideoRun(day: number, f: Fetch = fetch): Promise<VideoRun> {
  const title = videoRunTitle(day);
  let runs: Run[];
  try {
    runs = (await gh<{ workflow_runs: Run[] }>(`/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&branch=main&per_page=20`, f)).body?.workflow_runs ?? [];
  } catch (err) {
    return { state: "waiting", why: `the runs couldn't be read (${String(err instanceof Error ? err.message : err).slice(0, 120)})` };
  }
  const run = runs
    .filter((r) => r.display_title === title && r.event === "workflow_dispatch" && r.head_branch === "main" && (r.path ?? `.github/workflows/${WORKFLOW}`) === `.github/workflows/${WORKFLOW}`)
    .filter((r) => r.repository && r.head_repository && r.head_repository.id === r.repository.id)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  if (!run) return { state: "waiting", why: "no run yet" };
  if (run.status !== "completed") return { state: "waiting", why: `the run is ${run.status}` };
  if (run.conclusion !== "success") return { state: "failed", why: `the run ended "${run.conclusion}"` };
  try {
    const arts = (await gh<{ artifacts: Artifact[] }>(`/actions/runs/${run.id}/artifacts`, f)).body?.artifacts ?? [];
    const file = arts.find((a) => a.name === videoFileName(day) && !a.expired);
    if (!file) return { state: "failed", why: "the run kept no video" };
    if (file.size_in_bytes > MAX_BYTES) return { state: "failed", why: `the video is ${file.size_in_bytes} bytes` };
    // GitHub answers with a signed address for the file: fetched with no token (it is another host).
    const at = await f(`${API}/actions/artifacts/${file.id}/zip`, { headers: headers(), redirect: "manual", signal: AbortSignal.timeout(CALL_MS) });
    const where = at.headers.get("location");
    if (at.status < 300 || at.status >= 400 || !where) throw new Error(`GitHub answered ${at.status} for the file`);
    const res = await f(where, { signal: AbortSignal.timeout(FILE_MS) });
    if (!res.ok) throw new Error(`the file answered ${res.status}`);
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > MAX_BYTES || !isMp4(bytes)) return { state: "failed", why: `the file isn't an MP4 (${bytes.byteLength} bytes)` };
    return { state: "ready", bytes };
  } catch (err) {
    return { state: "waiting", why: `the video couldn't be fetched (${String(err instanceof Error ? err.message : err).slice(0, 120)})` };
  }
}
