/**
 * The console's tabs and their addresses: `/admin/<slug>` opens a tab, `/admin` opens Pulse.
 *
 * Pure (no React), so the route (`app/admin/[[...tab]]/page.tsx`: the static params, the 404 for
 * an unknown tab, each tab's title) and the console (`AdminConsole`: the buttons, the shortcuts,
 * back and forward) read one list. A tab's slug is its address: renaming one breaks every link the
 * owner saved, so add a tab rather than rename one.
 */

export type AdminSection = "Analytics" | "Operations" | "Settings";

export interface AdminTabMeta {
  /** The address after `/admin/`, and the tab's id in the console. */
  slug: string;
  label: string;
  section: AdminSection;
}

/**
 * The order is the digit shortcuts' order (1 to 9, then 0 for the tenth); Sets, Dictionary, and
 * Card Studio come after the first ten on purpose, so the tabs above keep their numbers.
 */
export const ADMIN_TABS = [
  { slug: "pulse", label: "Pulse", section: "Analytics" },
  { slug: "players", label: "Players", section: "Analytics" },
  { slug: "reports", label: "Reports", section: "Analytics" },
  { slug: "economy", label: "Economy", section: "Analytics" },
  { slug: "supply", label: "Supply", section: "Analytics" },
  { slug: "system", label: "System", section: "Operations" },
  { slug: "launch", label: "Launch", section: "Operations" },
  { slug: "treasury", label: "Treasury & Pools", section: "Operations" },
  { slug: "shop", label: "Shop", section: "Operations" },
  { slug: "parameters", label: "Parameters", section: "Operations" },
  { slug: "keeper", label: "Keeper", section: "Operations" },
  { slug: "access", label: "Access & Safety", section: "Operations" },
  { slug: "sets", label: "Sets", section: "Operations" },
  { slug: "dictionary", label: "Dictionary", section: "Operations" },
  { slug: "card-studio", label: "Card Studio", section: "Operations" },
  { slug: "deployments", label: "Deployments", section: "Settings" },
  { slug: "broadcast", label: "Broadcast", section: "Settings" },
  { slug: "notifications", label: "Notifications", section: "Settings" },
  { slug: "finances", label: "Finances", section: "Analytics" },
] as const satisfies readonly AdminTabMeta[];

export type AdminTabSlug = (typeof ADMIN_TABS)[number]["slug"];

export const ADMIN_SECTIONS: readonly AdminSection[] = ["Analytics", "Operations", "Settings"];

/** The tab `/admin` opens. */
export const DEFAULT_TAB: AdminTabSlug = "pulse";

/** Only ten digits exist, so only the first ten tabs have a shortcut. */
export const SHORTCUT_MAX = 10;

export const ADMIN_BASE = "/admin";

const BY_SLUG = new Map<string, AdminTabMeta>(ADMIN_TABS.map((t) => [t.slug, t]));

export function isAdminTab(slug: string): slug is AdminTabSlug {
  return BY_SLUG.has(slug);
}

export function adminTabMeta(slug: AdminTabSlug): AdminTabMeta {
  return BY_SLUG.get(slug)!;
}

/** A tab's address. */
export function adminTabPath(slug: AdminTabSlug): string {
  return `${ADMIN_BASE}/${slug}`;
}

/**
 * The tab a path names: `/admin` and `/admin/` are the default tab, `/admin/<slug>` (with or
 * without a trailing slash) is that tab, and anything else is null (the route answers 404 for it).
 */
export function adminTabFromPath(pathname: string | null | undefined): AdminTabSlug | null {
  if (!pathname) return null;
  const path = pathname.replace(/\/+$/, "");
  if (path === ADMIN_BASE) return DEFAULT_TAB;
  if (!path.startsWith(`${ADMIN_BASE}/`)) return null;
  const rest = path.slice(ADMIN_BASE.length + 1);
  return isAdminTab(rest) ? rest : null;
}

/** The browser tab's title for a console tab. */
export function adminTabTitle(slug: AdminTabSlug): string {
  return `${adminTabMeta(slug).label} · Lexigotchi Operator`;
}

/** The digit that opens a tab ("1" to "9", "0" for the tenth), or null past the tenth. */
export function adminTabShortcut(slug: AdminTabSlug): string | null {
  const n = ADMIN_TABS.findIndex((t) => t.slug === slug) + 1;
  if (n < 1 || n > SHORTCUT_MAX) return null;
  return n === 10 ? "0" : String(n);
}

/** The tab a digit key opens, or null. */
export function adminTabOfKey(key: string): AdminTabSlug | null {
  const n = key === "0" ? 10 : /^[1-9]$/.test(key) ? Number(key) : 0;
  if (n < 1 || n > Math.min(SHORTCUT_MAX, ADMIN_TABS.length)) return null;
  return ADMIN_TABS[n - 1].slug;
}
