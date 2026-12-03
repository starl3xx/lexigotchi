"use client";
/**
 * The operator console shell — modeled on the Griddle admin dashboard: sectioned tab groups
 * (Analytics · Operations · Settings), each tab self-contained, with a persistent status strip and
 * keyboard shortcuts (LHAW parity). Rendered in Lexigotchi's cel / aged-paper design language.
 *
 * Each tab is an address (`/admin/<tab>`, `lib/admin/tabs`): the buttons are links, so a tab can be
 * saved, shared, or opened in a new browser tab, and back and forward move between tabs.
 */
import { Lockup } from "@/components/brand/Lockup";
import { ParlorLampButton } from "@/components/game/ParlorLampButton";
import { useEffect, type MouseEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { StatusStrip } from "./StatusStrip";
import {
  BookOpen,
  ChartLineUp,
  Cube,
  CurrencyDollar,
  Faders,
  Gauge,
  GearSix,
  ListChecks,
  Megaphone,
  BellRinging,
  RocketLaunch,
  ShieldCheck,
  Sparkle,
  Stack,
  Storefront,
  TelegramLogo,
  UserList,
  Wallet,
  Wrench,
} from "./icons";
import { PulseTab } from "./tabs/PulseTab";
import { EconomyTab } from "./tabs/EconomyTab";
import { SupplyTab } from "./tabs/SupplyTab";
import { LaunchTab } from "./tabs/LaunchTab";
import { TreasuryTab } from "./tabs/TreasuryTab";
import { ParametersTab } from "./tabs/ParametersTab";
import { KeeperTab } from "./tabs/KeeperTab";
import { AccessTab } from "./tabs/AccessTab";
import { DeploymentsTab } from "./tabs/DeploymentsTab";
import { BroadcastTab } from "./tabs/BroadcastTab";
import { NotificationsTab } from "./tabs/NotificationsTab";
import { PlayersTab } from "./tabs/PlayersTab";
import { ReportsTab } from "./tabs/ReportsTab";
import { SystemTab } from "./tabs/SystemTab";
import { ShopTab } from "./tabs/ShopTab";
import { SetsTab } from "./tabs/SetsTab";
import { DictionaryTab } from "./tabs/DictionaryTab";
import { CardStudioTab } from "./tabs/CardStudioTab";
import { FinancesTab } from "./tabs/FinancesTab";
import { useWordPrice } from "@/lib/oracle/useWordPrice";
import {
  ADMIN_SECTIONS,
  ADMIN_TABS,
  DEFAULT_TAB,
  adminTabFromPath,
  adminTabOfKey,
  adminTabPath,
  adminTabShortcut,
  adminTabTitle,
  type AdminTabSlug,
} from "@/lib/admin/tabs";

/** What each tab draws, by its address (`lib/admin/tabs` holds the order, labels, and sections). */
const TAB_VIEW: Record<AdminTabSlug, { icon: ReactNode; render: () => ReactNode }> = {
  pulse: { icon: <Gauge weight="bold" size={15} />, render: () => <PulseTab /> },
  players: { icon: <UserList weight="bold" size={15} />, render: () => <PlayersTab /> },
  reports: { icon: <TelegramLogo weight="bold" size={15} />, render: () => <ReportsTab /> },
  economy: { icon: <ChartLineUp weight="bold" size={15} />, render: () => <EconomyTab /> },
  supply: { icon: <Stack weight="bold" size={15} />, render: () => <SupplyTab /> },
  system: { icon: <GearSix weight="bold" size={15} />, render: () => <SystemTab /> },
  launch: { icon: <RocketLaunch weight="bold" size={15} />, render: () => <LaunchTab /> },
  treasury: { icon: <Wallet weight="bold" size={15} />, render: () => <TreasuryTab /> },
  shop: { icon: <Storefront weight="bold" size={15} />, render: () => <ShopTab /> },
  parameters: { icon: <Faders weight="bold" size={15} />, render: () => <ParametersTab /> },
  keeper: { icon: <Wrench weight="bold" size={15} />, render: () => <KeeperTab /> },
  access: { icon: <ShieldCheck weight="bold" size={15} />, render: () => <AccessTab /> },
  sets: { icon: <Cube weight="bold" size={15} />, render: () => <SetsTab /> },
  dictionary: { icon: <BookOpen weight="bold" size={15} />, render: () => <DictionaryTab /> },
  "card-studio": { icon: <Sparkle weight="bold" size={15} />, render: () => <CardStudioTab /> },
  deployments: { icon: <ListChecks weight="bold" size={15} />, render: () => <DeploymentsTab /> },
  broadcast: { icon: <Megaphone weight="bold" size={15} />, render: () => <BroadcastTab /> },
  notifications: { icon: <BellRinging weight="bold" size={15} />, render: () => <NotificationsTab /> },
  finances: { icon: <CurrencyDollar weight="bold" size={15} />, render: () => <FinancesTab /> },
};

/**
 * Open a tab by its address without a page load. The browser's own history call: Next keeps
 * `usePathname` in step with it and draws nothing again, so the console (in the layout) keeps its
 * forms and Execute in wallet's lock. Back and forward come through `usePathname` as well.
 */
function openTab(slug: AdminTabSlug) {
  const path = adminTabPath(slug);
  if (window.location.pathname !== path) window.history.pushState(null, "", path);
}

export function AdminConsole({ operator }: { operator: { label: string; kind: "fid" | "wallet" | "dev" } }) {
  // The tab is the address (`/admin/<tab>`); an address the route doesn't know never draws this
  // (it answers 404), so the fallback is only for the moment before the router reports a path.
  const active: AdminTabSlug = adminTabFromPath(usePathname()) ?? DEFAULT_TAB;
  // Live $WORD peg — every USD→wei the console builds (TxPlan, Treasury, Launch ctor args) reads
  // the peg cell at call time, so this top-level mount is what prices them off the market.
  useWordPrice();

  // The browser tab names the console tab, so a row of them (or the history list) says which is
  // which. The route sets it on a page load; a switch inside the console sets it here.
  useEffect(() => {
    document.title = adminTabTitle(active);
  }, [active]);

  // Keyboard shortcuts 1–9,0 → tab order (skip when typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // don't hijack Cmd/Ctrl/Alt+number
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const slug = adminTabOfKey(e.key);
      if (slug) openTab(slug);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A plain click switches in place; a click that asks for a new browser tab or window (Cmd, Ctrl,
  // Shift, the middle button) is left to the browser, which opens the tab's own address.
  const onTabClick = (e: MouseEvent<HTMLAnchorElement>, slug: AdminTabSlug) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openTab(slug);
  };

  return (
    <div className="tabletop-surface min-h-screen">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            {/* the game's lockup, alive, as everywhere the game is named (decisions.md #56) */}
            <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-3xl font-extrabold tracking-tight">
              <Lockup alive height={44} />
              <span>Operator</span>
            </h1>
            <p className="mt-1 text-sm text-ink/55">
              Owner / operator console ·{" "}
              <span className="font-mono">
                {operator.kind === "dev" ? "dev-open" : operator.label}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ParlorLampButton size="sm" />
            <a href="/play" className="rounded-lg border-2 border-ink bg-card px-3 py-1.5 text-sm font-bold active:translate-y-[1px]">
              ▶ Open game
            </a>
          </div>
        </header>

        <StatusStrip />

        <nav aria-label="Console tabs">
          {ADMIN_SECTIONS.map((section) => {
            const tabs = ADMIN_TABS.filter((t) => t.section === section);
            return (
              <div key={section} className="mb-4">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink/40">{section}</div>
                <div className="flex flex-wrap gap-2">
                  {tabs.map((t) => {
                    const on = t.slug === active;
                    const key = adminTabShortcut(t.slug);
                    return (
                      <a
                        key={t.slug}
                        href={adminTabPath(t.slug)}
                        onClick={(e) => onTabClick(e, t.slug)}
                        aria-current={on ? "page" : undefined}
                        className={`inline-flex items-center gap-1.5 rounded-xl border-[3px] border-ink px-3 py-1.5 text-sm font-extrabold shadow-[2px_2px_0_#1b1714] transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none ${
                          on ? "bg-candy text-paper" : "bg-card text-ink"
                        }`}
                        title={key ? `${t.label} (${key})` : t.label}
                      >
                        {TAB_VIEW[t.slug].icon}
                        {t.label}
                      </a>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="mt-6">{TAB_VIEW[active].render()}</div>
      </div>
    </div>
  );
}
