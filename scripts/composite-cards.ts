#!/usr/bin/env tsx
/**
 * Compose 2-up (side-by-side) or 2×2 (four-card grid) 1920×1080 social graphics for Typefully / X /
 * Farcaster with Lexigotchi's exact concentric rounded card corners (`CARD_CORNER = 26 / 1200`),
 * Night Table / Daylight Linen outer borders, and offset shadows.
 *
 * Usage:
 *   npx tsx scripts/composite-cards.ts --layout 2up --ground navy --out out.png card1.png card2.png
 *   npx tsx scripts/composite-cards.ts --layout 2x2 --ground navy --out out.png c1.png c2.png c3.png c4.png
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  composeCardGrid,
  type CompositeGround,
  type CompositeLayout,
} from "@/lib/cardArt/cardComposite";

function usage(): never {
  console.error(
    "Usage: npx tsx scripts/composite-cards.ts --layout <2up|2x2> [--ground <navy|dark|light>] --out <file.png> <card1.png> <card2.png> [...]",
  );
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  let layout: CompositeLayout | null = null;
  let ground: CompositeGround = "navy";
  let outPath = "";
  const inputs: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--layout") {
      const v = args[++i];
      if (v !== "2up" && v !== "2x2") usage();
      layout = v;
    } else if (a === "--ground") {
      const v = args[++i];
      if (v !== "navy" && v !== "dark" && v !== "light") usage();
      ground = v;
    } else if (a === "--out" || a === "-o") {
      const v = args[++i];
      if (!v || v.startsWith("-")) usage();
      outPath = v;
    } else if (a.startsWith("-")) {
      usage();
    } else {
      inputs.push(a);
    }
  }

  if (!layout || !outPath || inputs.length === 0) usage();

  const buffers = inputs.map((p) => readFileSync(p));
  const png = await composeCardGrid(buffers, { layout, ground });
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, png);
  console.log(`Wrote ${outPath} (${png.length.toLocaleString("en-US")} bytes, ${layout}, ${ground})`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
