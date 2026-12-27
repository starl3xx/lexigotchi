"use client";
/**
 * Captures `?ref=<slug>` on any public entry route (`/`, `/s/*`, `/dictionary`, `/daily`, `/c/*`,
 * `/play`) into tab-scoped `sessionStorage` (zero cookies, zero wallet imports) so links pointed
 * at the landing page or a shared word card still attribute when the player enters `/play`.
 */
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { captureRefFromUrl } from "@/lib/referrals";

export function RefCapture() {
  const pathname = usePathname();
  useEffect(() => {
    captureRefFromUrl();
  }, [pathname]);
  return null;
}
