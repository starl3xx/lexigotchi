// @vitest-environment jsdom
/**
 * The operator console's times (components/admin/time): on the device's own clock, with the zone's
 * name beside each, wherever the console shows a time or asks for one. The owner, 2026-11-28: "the
 * sets tab (and anywhere else on /admin) needs to use my timezone, not UTC, so I don't get
 * confused".
 *
 * A test names a zone; the console never does (the device's own is used).
 */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { UtcClock, clockOf, dateValueOf, dayOf, localized, when, zoneName } from "@/components/admin/time";

const WINTER = "2026-11-29T00:15:00.000Z";
const SUMMER = "2026-07-04T00:15:00.000Z";
const WEST = "America/Chicago"; // behind UTC, with daylight saving
const EAST = "Europe/Berlin"; // ahead of UTC, with daylight saving

describe("a moment, on the device's clock", () => {
  it("says the day, the time, and the zone's name: in winter and in summer, behind UTC and ahead of it", () => {
    expect(when(WINTER, WEST)).toBe("Nov 28, 6:15 PM CST");
    expect(when(SUMMER, WEST)).toBe("Jul 3, 7:15 PM CDT");
    expect(when(WINTER, EAST)).toBe("Nov 29, 1:15 AM GMT+1");
    expect(when(SUMMER, EAST)).toBe("Jul 4, 2:15 AM GMT+2");
    // the same moment as a number (a chain's seconds × 1000) and as a Date
    expect(when(Date.parse(WINTER), WEST)).toBe("Nov 28, 6:15 PM CST");
    expect(when(new Date(WINTER), WEST)).toBe("Nov 28, 6:15 PM CST");
  });

  it("is plain text: ordinary spaces, whatever the engine puts before PM", () => {
    for (const z of [WEST, EAST, "UTC", "Asia/Tokyo"]) expect(when(WINTER, z)).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} (AM|PM) [A-Z0-9+:-]+$/);
  });

  it("says a dash for no moment, and for one it can't read", () => {
    for (const none of [null, undefined, "", "nonsense"]) expect(when(none)).toBe("–");
    expect(dayOf(null)).toBe("–");
  });

  it("the day alone is the device's day, not UTC's", () => {
    expect(dayOf(WINTER, WEST)).toBe("Nov 28"); // 00:15 UTC on the 29th is still the 28th there
    expect(dayOf(WINTER, EAST)).toBe("Nov 29");
    // and so is a date field's value (Card Studio's case date): "today" is the operator's today
    expect(dateValueOf(WINTER, WEST)).toBe("2026-11-28");
    expect(dateValueOf(WINTER, EAST)).toBe("2026-11-29");
    expect(dateValueOf(null)).toBe("");
  });

  it("names the zone, for a field's hint", () => {
    expect(zoneName(WINTER, WEST)).toBe("CST");
    expect(zoneName(SUMMER, WEST)).toBe("CDT");
  });
});

describe("a clock time that is fixed in UTC (a cron, the start of the game's day)", () => {
  it("falls where it falls today: daylight saving moves it by an hour", () => {
    expect(clockOf("00:05", WINTER, WEST)).toBe("6:05 PM CST");
    expect(clockOf("00:05", SUMMER, WEST)).toBe("7:05 PM CDT");
    expect(clockOf("13:00", WINTER, WEST)).toBe("7:00 AM CST");
    expect(clockOf("13:00", WINTER, EAST)).toBe("2:00 PM GMT+1");
  });

  it("in a sentence, keeps the UTC value in its tooltip (the cron table and the runbook are in UTC)", () => {
    const { container } = render(<UtcClock at="00:05" />);
    const time = container.querySelector("time")!;
    expect(time.getAttribute("title")).toBe("00:05 UTC");
    expect(time.textContent).toBe(clockOf("00:05"));
  });
});

describe("a text the server wrote with a moment in it", () => {
  it("says each moment on the device's clock, and leaves the rest as it was", () => {
    expect(localized("FIRST: the gate on “Garden” (5 words) until 2026-11-29T00:15:00.000Z.", WEST)).toBe("FIRST: the gate on “Garden” (5 words) until Nov 28, 6:15 PM CST.");
    expect(localized("from 2026-07-04T00:15:00Z to 2026-11-29T00:15:00.000Z", WEST)).toBe("from Jul 3, 7:15 PM CDT to Nov 28, 6:15 PM CST");
    expect(localized("Release “Garden”: the root adds 5 words and removes none.", WEST)).toBe("Release “Garden”: the root adds 5 words and removes none.");
  });
  it("the server still sends the moment as it is: only the console knows the device's zone", () => {
    const server = readFileSync(join(__dirname, "..", "src/lib/sets/server.ts"), "utf8");
    expect(server).toContain("until ${new Date(g.until * 1000).toISOString()}.");
    const tab = readFileSync(join(__dirname, "..", "src/components/admin/tabs/SetsTab.tsx"), "utf8");
    expect(tab).toContain("{i.note ? localized(i.note) : null}");
  });
});

describe("anywhere else on /admin", () => {
  const ROOT = join(__dirname, "..");
  const files = (dir: string): string[] =>
    readdirSync(join(ROOT, dir)).flatMap((name) => {
      const p = join(dir, name);
      return statSync(join(ROOT, p)).isDirectory() ? files(p) : /\.tsx?$/.test(name) ? [p] : [];
    });
  /** A file's code, without its comments (a comment may say "UTC": the game's day is one). */
  const code = (f: string) => readFileSync(join(ROOT, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const console_ = [...files("src/components/admin"), ...files("src/app/admin")];

  it("no file of the console prints a UTC time of its own", () => {
    /** The exceptions, each with its reason. */
    const ALLOW: Record<string, string> = {
      "src/components/admin/time.tsx": "the helper itself: it works a UTC clock time out, and puts the UTC value in a tooltip",
      "src/components/admin/tabs/LaunchTab.tsx": "`deployedAt` is a date written to the deployment registry, which leaves the console",
      "src/components/admin/tabs/KeeperTab.tsx": "names vercel.json's own value beside the device's time, so an operator can find it in that file",
    };
    const UTC = /getUTC|timeZone: "UTC"|toISOString\(\)\.slice|toUTCString|\bUTC\b/;
    const found = console_.filter((f) => UTC.test(code(f)));
    expect(found.filter((f) => !(f in ALLOW))).toEqual([]);
    // and every exception is still needed
    for (const f of Object.keys(ALLOW)) expect(found, f).toContain(f);
  });

  it("a time at the start of a line keeps the space before it (JSX drops a line break beside an element)", () => {
    // "The" at a line's end and the time on the next read as "The7:00 AM CST" (Bugbot on #357).
    for (const f of console_) {
      const lines = readFileSync(join(ROOT, f), "utf8").split("\n");
      lines.forEach((line, i) => {
        if (!/^\s*<UtcClock /.test(line)) return;
        const before = lines[i - 1].trim();
        // the line before ends a tag or an expression, or says the space itself
        expect(/[>}({]$/.test(before) || before === '{" "}', `${f}:${i + 1} follows “${before.slice(-30)}”`).toBe(true);
      });
    }
  });

  it("the old UTC helper is gone, and no tab formats a moment by hand", () => {
    const src = [...files("src/components"), ...files("src/app"), ...files("src/lib")];
    expect(src.filter((f) => /\bwhenUtc\b/.test(readFileSync(join(ROOT, f), "utf8")))).toEqual([]);
    const byHand = console_.filter((f) => f !== "src/components/admin/time.tsx" && /toLocale(Date|Time)String|Intl\.DateTimeFormat|Date\([^)]*\)\.toLocaleString\(/.test(code(f)));
    expect(byHand).toEqual([]);
  });

  it("the Sets tab's two time fields say whose clock they are on, and show a saved time the same way", () => {
    const tab = readFileSync(join(ROOT, "src/components/admin/tabs/SetsTab.tsx"), "utf8");
    expect(tab.match(/type="datetime-local"/g)).toHaveLength(2); // typed on the device's own clock, as ever
    expect(tab).toContain("`your time (${zoneName()}); empty = by hand`");
    expect(tab).toContain("`your time (${zoneName()}); the plan, you send it`");
    expect(tab).toContain("when(set.revealedAt)");
    expect(tab).toContain("when(set.releasedAt)");
    expect(tab).toContain("when(set.gateUntil)");
  });
});
