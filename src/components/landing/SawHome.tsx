"use client";
/** Notes that this tab has shown the homepage, so the game skips its intro (lib/sawHome). It draws nothing. */
import { useEffect } from "react";
import { markSawHome } from "@/lib/sawHome";

export function SawHome() {
  useEffect(markSawHome, []);
  return null;
}
