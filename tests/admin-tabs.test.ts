import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  ADMIN_TABS,
  DEFAULT_TAB,
  adminTabFromPath,
  adminTabOfKey,
  adminTabPath,
  adminTabShortcut,
  adminTabTitle,
  isAdminTab,
} from "@/lib/admin/tabs";
import { generateStaticParams } from "@/app/admin/[[...tab]]/page";

/** Each console tab has its own address (`/admin/<tab>`), and the owner saves and shares them. */
describe("the console's tab addresses", () => {
  it("every tab has a unique, URL-safe slug", () => {
    const slugs = ADMIN_TABS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z][a-z-]*$/);
  });

  it("keeps the addresses already handed out (a rename breaks a saved link)", () => {
    for (const s of ["pulse", "players", "sets", "dictionary", "card-studio", "treasury", "access", "system"]) {
      expect(isAdminTab(s), s).toBe(true);
    }
  });

  it("reads the tab from the path", () => {
    expect(adminTabFromPath("/admin")).toBe(DEFAULT_TAB);
    expect(adminTabFromPath("/admin/")).toBe(DEFAULT_TAB);
    expect(adminTabFromPath("/admin/sets")).toBe("sets");
    expect(adminTabFromPath("/admin/sets/")).toBe("sets");
    expect(adminTabFromPath("/admin/card-studio")).toBe("card-studio");
    expect(adminTabFromPath("/admin/nope")).toBeNull();
    expect(adminTabFromPath("/admin/sets/3")).toBeNull();
    expect(adminTabFromPath("/administrator")).toBeNull();
    expect(adminTabFromPath("/play")).toBeNull();
    expect(adminTabFromPath(null)).toBeNull();
  });

  it("round-trips every tab through its path", () => {
    for (const t of ADMIN_TABS) expect(adminTabFromPath(adminTabPath(t.slug))).toBe(t.slug);
  });

  it("the route builds /admin and exactly one page per tab, nothing deeper", () => {
    const params = generateStaticParams();
    expect(params).toContainEqual({ tab: [] });
    const built = params.filter((p) => p.tab && p.tab.length > 0).map((p) => p.tab!.join("/"));
    expect(built.sort()).toEqual(ADMIN_TABS.map((t) => t.slug).sort());
  });

  it("names the browser tab after the console tab", () => {
    expect(adminTabTitle("sets")).toBe("Sets · Lexigotchi Operator");
  });

  it("digits 1 to 9 and 0 open the first ten tabs, and the shortcut shown matches the key", () => {
    expect(adminTabOfKey("1")).toBe(ADMIN_TABS[0].slug);
    expect(adminTabOfKey("0")).toBe(ADMIN_TABS[9].slug);
    expect(adminTabOfKey("a")).toBeNull();
    for (const t of ADMIN_TABS) {
      const key = adminTabShortcut(t.slug);
      if (key) expect(adminTabOfKey(key)).toBe(t.slug);
    }
    expect(ADMIN_TABS.filter((t) => adminTabShortcut(t.slug)).length).toBe(Math.min(10, ADMIN_TABS.length));
  });

  it("the console draws a view for every tab and switches by address, never a page load", () => {
    const src = readFileSync("src/components/admin/AdminConsole.tsx", "utf8");
    for (const t of ADMIN_TABS) expect(src, t.slug).toMatch(new RegExp(`["]?${t.slug}["]?: \\{ icon:`));
    expect(src).toMatch(/window\.history\.pushState/);
    expect(src).toMatch(/usePathname\(\)/);
  });

  it("the gate and console live in the layout, so a tab switch never remounts them", () => {
    expect(readFileSync("src/app/admin/layout.tsx", "utf8")).toMatch(/<AdminGate \/>/);
    expect(readFileSync("src/app/admin/[[...tab]]/page.tsx", "utf8")).not.toMatch(/AdminGate/);
  });
});
