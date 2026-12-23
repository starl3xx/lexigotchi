/**
 * The built code draws what the source draws. Next's minifier (15.5.19) joins the pieces of a
 * drawing's markup when it knows a constant inside them, and it can drop the text that follows: one
 * card face came out with `cy="274<circle`, which is not SVG, so every picture the server made of
 * it was blank paper. The tests run the source and never see it. Runs after every build
 * (`postbuild`), so a deploy that would ship a cut drawing fails instead.
 *
 * It looks in every built script, the server's and the browser's, for an SVG attribute whose value
 * runs into the next tag with no closing quote.
 *
 *   npm run check:bundle                # after `next build`
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const CUT = /[\s'`][a-z][a-zA-Z0-9:-]*="[^"<>`'={};\n]{1,200}<\/?(?:svg|g|defs|use|path|rect|circle|ellipse|line|polygon|polyline|image|stop|clipPath|linearGradient|radialGradient)\b/g;

/** Every place in a built script where a drawing's text was cut inside an attribute. */
export function cutDrawingsIn(text: string): string[] {
  return [...text.matchAll(CUT)].map((m) => m[0].trim());
}

function scripts(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) scripts(p, out);
    else if (name.endsWith(".js")) out.push(p);
  }
  return out;
}

function main(): void {
  const next = join(process.cwd(), ".next");
  const server = scripts(join(next, "server"));
  const browser = scripts(join(next, "static"));
  if (server.length === 0 || browser.length === 0) throw new Error("no built scripts under .next: run it after `next build`");
  const cut = [...server, ...browser].flatMap((f) => cutDrawingsIn(readFileSync(f, "utf8")).map((at) => ({ f: relative(process.cwd(), f), at })));
  console.log(`bundle art: ${server.length} server scripts and ${browser.length} browser scripts; ${cut.length} cut drawings`);
  if (cut.length) {
    for (const c of cut) console.error(`✗ ${c.f}: ${c.at}`);
    console.error("The minifier cut a drawing. Find it by its last value, and build that markup through a function (see `disc` in cardArt/faces/harborsunset.ts).");
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
