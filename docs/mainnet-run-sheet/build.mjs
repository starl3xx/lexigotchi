#!/usr/bin/env node
// Builds the run-sheet page from run-sheet.md: `npm run run-sheet:build -- --out <file.html>`.
// The page is page.html with the parsed sheet inlined as JSON. Publishing it is a separate step
// (README.md, "Updating the page"): this script never sends anything anywhere.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseRunSheet, validate } from "./parse.mjs";

export const HERE = dirname(fileURLToPath(import.meta.url));

/** The parsed sheet, with each `include="file"` block filled from that file in this folder. */
export function load() {
  const sheet = parseRunSheet(readFileSync(join(HERE, "run-sheet.md"), "utf8"));
  for (const sec of sheet.sections)
    for (const st of sec.steps)
      for (const b of st.blocks) if (b.include) b.code = readFileSync(join(HERE, b.include), "utf8").replace(/\s+$/, "");
  return sheet;
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function render(sheet) {
  const page = readFileSync(join(HERE, "page.html"), "utf8");
  // JSON inside a <script> stays JSON: only `<` is escaped, so "</script>" can never close it early.
  const json = JSON.stringify(sheet).replace(/</g, "\\u003c");
  return page.replace("@@TITLE@@", esc(sheet.meta.title || "Run sheet")).replace("/*@@RUN@@*/", () => json);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sheet = load();
  const bad = validate(sheet);
  if (bad.length) {
    console.error("run-sheet.md has problems:\n- " + bad.join("\n- "));
    process.exit(1);
  }
  const i = process.argv.indexOf("--out");
  const out = i > 0 ? process.argv[i + 1] : null;
  const steps = sheet.sections.reduce((n, s) => n + s.steps.length, 0);
  if (!out) {
    console.log(`run-sheet.md is sound: ${sheet.sections.length} sections, ${steps} steps. Pass --out <file.html> to write the page.`);
    process.exit(0);
  }
  writeFileSync(out, render(sheet));
  console.log(`Wrote ${out}: ${sheet.sections.length} sections, ${steps} steps.`);
}
