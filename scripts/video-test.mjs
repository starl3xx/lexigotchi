/**
 * The video test (decisions.md #131): can a browser with no screen make the share video, so a post
 * on X can carry it? Opens /video-lab (src/app/video-lab) in headless browsers, waits for the
 * game's own video maker, and keeps the MP4 and a report of what each browser could do.
 *
 *   node scripts/video-test.mjs [url] [out-dir]
 *   default: http://localhost:3000/video-lab?w=crane  out/video-test
 *
 * Two browsers, because the answer differs: Google Chrome (Playwright's `chrome` channel: the
 * runner's own, which carries the H.264 encoder) and Playwright's bundled Chromium (which may not:
 * it is built without the proprietary codecs). A browser that isn't installed is reported, not a
 * failure. With no GPU, WebGL is drawn by SwiftShader, in software. On a Mac, Metal.
 *
 * Writes `<out>/report.json`, `<out>/<word>-<browser>.mp4` for each browser that made one, and a
 * Markdown table to `$GITHUB_STEP_SUMMARY` when it is set. Exits 1 when no browser made a video.
 *
 * `VIDEO_BROWSERS=chrome,chromium` names the browsers to try, in order, and `VIDEO_FIRST=1` stops
 * at the first video made: the X post's run (.github/workflows/reveal-video.yml, decisions.md #132)
 * needs one video, soon.
 */
import { chromium } from "playwright";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const url = args.find((a) => /^https?:\/\//.test(a)) ?? "http://localhost:3000/video-lab?w=crane";
const out = args.find((a) => !/^https?:\/\//.test(a)) ?? "out/video-test";
mkdirSync(out, { recursive: true });

const GL_ARGS = process.platform === "darwin" ? ["--use-angle=metal"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const ALL_BROWSERS = [
  { name: "chrome", options: { channel: "chrome" } },
  { name: "chromium", options: {} },
];
const asked = (process.env.VIDEO_BROWSERS ?? "").split(",").map((b) => b.trim()).filter(Boolean);
const BROWSERS = asked.length ? asked.map((name) => ALL_BROWSERS.find((b) => b.name === name)).filter(Boolean) : ALL_BROWSERS;
const FIRST = process.env.VIDEO_FIRST === "1";
const WAIT_MS = 240_000;

const report = { url, platform: `${process.platform} ${process.arch}`, browsers: [] };
for (const { name, options } of BROWSERS) {
  const row = { browser: name, launched: false, version: null, lab: null, file: null, errors: [] };
  report.browsers.push(row);
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: GL_ARGS, ...options });
    row.launched = true;
    row.version = browser.version();
    const page = await browser.newPage();
    page.on("pageerror", (e) => row.errors.push(`pageerror: ${String(e).slice(0, 200)}`));
    page.on("console", (m) => m.type() === "error" && row.errors.push(`console: ${m.text().slice(0, 200)}`));
    await page.goto(url, { waitUntil: "load", timeout: 120_000 });
    await page.waitForFunction(() => ["done", "failed"].includes(window.__videoLab?.status), null, { timeout: WAIT_MS, polling: 500 });
    row.lab = await page.evaluate(() => window.__videoLab);
    if (row.lab.status === "done") {
      const b64 = await page.evaluate(() => window.__videoLabBytes());
      if (b64) {
        row.file = `${row.lab.word.toLowerCase()}-${name}.mp4`;
        writeFileSync(join(out, row.file), Buffer.from(b64, "base64"));
      }
    }
  } catch (e) {
    row.errors.push(String(e instanceof Error ? e.message : e).split("\n")[0].slice(0, 300));
    if (!row.lab) row.lab = await browser?.contexts()[0]?.pages()[0]?.evaluate(() => window.__videoLab).catch(() => null) ?? null;
  } finally {
    await browser?.close().catch(() => {});
  }
  if (FIRST && row.file) break;
  console.log(`${name}: ${row.file ? `made ${row.file} in ${row.lab.ms} ms` : `no video (${row.lab?.error ?? row.errors[0] ?? "unknown"})`}`);
}
writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 2));

// The job's summary: one row a browser, then each one's codec answers.
if (process.env.GITHUB_STEP_SUMMARY) {
  const cell = (v) => String(v ?? "—").replace(/\|/g, "\\|");
  const lines = ["## Video test", "", `\`${url}\` on ${report.platform}`, "", "| Browser | Version | WebGL renderer | Chosen H.264 | Made in | Size | Result |", "|---|---|---|---|---|---|---|"];
  for (const r of report.browsers) {
    const spec = r.lab?.spec ? `${r.lab.spec.codec} ${r.lab.spec.width}×${r.lab.spec.height}` : "none";
    const result = r.file ? `✅ ${r.file}` : `❌ ${r.lab?.error ?? r.errors[0] ?? (r.launched ? "no answer" : "not installed")}`;
    lines.push(`| ${r.browser} | ${cell(r.version)} | ${cell(r.lab?.webgl?.renderer)} | ${cell(spec)} | ${r.lab?.ms ? `${(r.lab.ms / 1000).toFixed(1)} s` : "—"} | ${r.lab?.bytes ? `${(r.lab.bytes / 1e6).toFixed(2)} MB` : "—"} | ${cell(result)} |`);
  }
  for (const r of report.browsers.filter((r) => r.lab?.codecs?.length)) {
    lines.push("", `<details><summary>${r.browser}: the encoder's answers</summary>`, "", "| Size | Codec | Supported |", "|---|---|---|");
    for (const c of r.lab.codecs) lines.push(`| ${c.size} | ${c.codec} | ${c.supported === null ? `error: ${cell(c.error)}` : c.supported ? "yes" : "no"} |`);
    lines.push("", "</details>");
  }
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}

process.exit(report.browsers.some((r) => r.file) ? 0 : 1);
