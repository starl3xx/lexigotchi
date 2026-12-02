import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ADMIN_TABS, DEFAULT_TAB, adminTabTitle, isAdminTab, type AdminTabSlug } from "@/lib/admin/tabs";

/**
 * Each console tab's address: `/admin` (Pulse) and `/admin/<tab>` (`lib/admin/tabs`). The console
 * itself is in the layout, so it stays mounted while the address changes: a tab switch keeps the
 * gate, the forms, and Execute in wallet's lock (`useAdminExecute`). This page only says which
 * addresses exist (any other answers 404) and names the browser tab.
 */

type Params = { tab?: string[] };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return [{ tab: [] }, ...ADMIN_TABS.map((t) => ({ tab: [t.slug] }))];
}

function slugOf(tab: string[] | undefined): AdminTabSlug | null {
  if (!tab || tab.length === 0) return DEFAULT_TAB;
  if (tab.length === 1 && isAdminTab(tab[0])) return tab[0];
  return null;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const slug = slugOf((await params).tab);
  return slug ? { title: adminTabTitle(slug) } : {};
}

export default async function AdminTabPage({ params }: { params: Promise<Params> }) {
  if (!slugOf((await params).tab)) notFound();
  return null;
}
