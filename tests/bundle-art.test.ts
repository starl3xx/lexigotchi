import { describe, expect, it } from "vitest";
import { cutDrawingsIn } from "../scripts/check-bundle-art";
import { cardArt } from "../src/lib/cardArt/scenes";
import { SCENE_IDS } from "../src/lib/scenes";
import pkg from "../package.json";

describe("the check on the built drawings (scripts/check-bundle-art.ts)", () => {
  it("finds a drawing the minifier cut", () => {
    expect(cutDrawingsIn(`let d='<circle cx="166" cy="274<circle cx="166" cy="274" r="38"/>'`)).toEqual([`cy="274<circle`]);
    expect(cutDrawingsIn(`let d='<circle cx="166" cy="274" r="38<circle cx="166" cy="274" r="32"/>'`)).toEqual([`r="38<circle`]);
  });

  it("passes whole markup and ordinary minified code", () => {
    for (const id of SCENE_IDS) expect(cutDrawingsIn(cardArt(id, "Common")), id).toEqual([]);
    expect(cutDrawingsIn(`l="<path d=",t="a";for(e=0;e<g;e++)x="<g>"`)).toEqual([]);
  });

  it("runs after every build", () => {
    expect(pkg.scripts.postbuild).toContain("check:bundle");
    expect(pkg.scripts["check:bundle"]).toContain("check-bundle-art.ts");
  });
});
