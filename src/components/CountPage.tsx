"use client";
/** Counts a visit to a page outside the game (lib/analytics). It draws nothing. */
import { useEffect } from "react";
import { countPage, type CountedPage } from "@/lib/analytics";

export function CountPage({ page }: { page: CountedPage }) {
  useEffect(() => countPage(page), [page]);
  return null;
}
