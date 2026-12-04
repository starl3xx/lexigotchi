/**
 * The top bar (decisions.md #77; starl3xx, 2026-11-28, choosing H2, T-B, and L-A on the "Top Bar and
 * Mailbox" page): the player's corner is their picture standing on the end of the balance's plate.
 *
 * The bar's fit was measured in a browser at 320, 360, 390, 424, 768, and 1280 px, in Chromium and
 * WebKit, for the practice and the testnet game, with a balance of "999.9B", "$WORD (~$1.2K USD)",
 * the longest page title, and a 36 px slot for the mailbox button: these tests hold the rules that
 * measurement rests on, so a change to one of them is measured again.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fmtWord, fmtWordTenth } from "@/lib/wordAmount";

const app = readFileSync("src/components/game/GameApp.tsx", "utf8");
const block = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to, app.indexOf(from)));
const purse = block("function PurseButton()", "\n}\n");
const chip = block("function ViewerChip()", "\n}\n");
const bar = block("function TopBar(", "\n}\n");

describe("the balance to the tenth (the owner: \"we should round values to the tenth like we do in LHAW\")", () => {
  it("keeps the tenth, as Let's Have A Word does (\"5.0M\")", () => {
    expect(fmtWordTenth(85_430_000)).toBe("85.4M");
    expect(fmtWordTenth(5_000_000)).toBe("5.0M");
    expect(fmtWordTenth(1_234_567_890)).toBe("1.2B");
    expect(fmtWordTenth(950_000)).toBe("950.0K");
    expect(fmtWordTenth(512)).toBe("512");
    expect(fmtWordTenth(0)).toBe("0");
    expect(fmtWordTenth(-2_500_000)).toBe("-2.5M");
  });

  it("moves up a unit when the tenth rounds to a thousand, never \"1000.0K\"", () => {
    expect(fmtWordTenth(999_940)).toBe("999.9K");
    expect(fmtWordTenth(999_960)).toBe("1.0M");
    expect(fmtWordTenth(999_960_000)).toBe("1.0B");
    expect(fmtWordTenth(999.6)).toBe("1.0K");
    expect(fmtWordTenth(999.4)).toBe("999");
  });

  it("an amount it can't read is a dash, never 0", () => {
    expect(fmtWordTenth(Number.NaN)).toBe("–");
  });

  it("is the bar's alone: prices and the server's pictures keep fmtWord's two places", () => {
    expect(fmtWord(2_121_431)).toBe("2.12M");
    expect(purse).toContain("format={fmtWordTenth}");
    expect(app).not.toMatch(/format=\{fmtWord\}/);
  });
});

describe("the purse", () => {
  it("an unknown balance is a dash, never 0", () => {
    expect(purse).toMatch(/ready \? <TweenNumber value=\{state\.balance\} format=\{fmtWordTenth\} \/> : "–"/);
  });

  it("is a rounded plate (12 px corners, matching the tabletop controls), never a round chip, and its right end runs under the picture", () => {
    expect(purse).toContain("rounded-l-xl border-y-2 border-l-2");
    expect(purse).not.toContain("rounded-full");
  });

  it("says the owner's \"85.4M $WORD (~$15 USD)\" from lg, and \"test $WORD (≈$15)\" in the test game", () => {
    // a figure only at a live price (usdApprox), and the test game's in its own form (starl3xx, 2026-11-29)
    expect(purse).toContain("const usd = ready ? usdApprox(state.balance) : null;");
    expect(purse).toContain(
      'const wide = !usd ? unit : isTestWord(state) ? `test $WORD (${usd})` : `$WORD (~${fmtUsdShort(usdOf(state.balance))} USD)`;',
    );
    // the test network's mark holds before the balance is known (Bugbot on #369: on a phone the chip is gone)
    expect(purse).toContain("const unit = wordUnit(state);");
    expect(purse).toMatch(/className="hidden whitespace-nowrap text-xs text-ink\/70 lg:inline">\{wide\}/);
    expect(purse).toMatch(/lg:hidden">\{unit\}/);
  });

  it("the picture stands on it, the largest round thing in the bar, with the main card's ring", () => {
    expect(chip).toContain('const size = "h-11 w-11 md:h-12 md:w-12";');
    expect(chip.match(/border-\[3px\] border-ink/g)?.length).toBe(3); // loading, picture, smiley
    expect(chip.match(/-ml-4/g)?.length).toBe(2); // loading and the button
    expect(bar).toMatch(/<PurseButton \/>\s*<ViewerChip \/>/);
  });
});

// These hold the rules, not the order of a class list: #447 added `shrink-0` to the chips and made the
// title `truncate` (which keeps it on one line too), and the old patterns, written for one exact order,
// failed on main from then on although every rule still held.
describe("what gives way on a phone", () => {
  it("the Testnet chip shows from md only: on a phone, \"test $WORD\" beside the figure says it", () => {
    expect(bar).toMatch(/className="hidden [^"]*\bwhitespace-nowrap rounded-full [^"]*md:inline"[\s\S]{0,140}Testnet/);
  });

  it("the practice game's streak chip shows from md only", () => {
    expect(bar).toMatch(/className="hidden [^"]*\bitems-center gap-0\.5 rounded-full [^"]*md:inline-flex">\s*<GameIcon name="burn"/);
  });

  it("a page title stays on one line", () => {
    // `truncate` is overflow hidden, an ellipsis, and `white-space: nowrap`
    expect(bar).toMatch(/<h1 className="hidden [^"]*\b(whitespace-nowrap|truncate)\b[^"]*"/);
  });
});
