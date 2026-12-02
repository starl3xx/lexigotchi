"use client";
/**
 * The console's word list (GET /api/admin/words; decisions.md #111). The browser carries no word
 * list, so the tabs that check, browse, or count dictionary words ask the gated route for it. Null
 * while it loads, when it was refused, or when it failed: unknown, never "not a word".
 */
import { useMemo } from "react";
import type { AdminWordsPayload } from "@/app/api/admin/words/route";
import type { WordCategory } from "@/lib/admin/dictionaryPlan";
import { useAdminApi } from "./useAdminApi";

export interface AdminWords {
  /** Every dictionary word, A to Z. */
  words: readonly string[];
  /** Is it a dictionary word (any case)? */
  isWord: (word: string) => boolean;
  /** Each word's provenance label. */
  categories: ReadonlyMap<string, WordCategory>;
  mythics: readonly string[];
  qWords: readonly string[];
  doubledUltraRares: readonly string[];
}

export function useAdminWords() {
  const api = useAdminApi<AdminWordsPayload>("/api/admin/words");
  const data = api.data?.ok === true ? api.data : null;
  const words = useMemo<AdminWords | null>(() => {
    if (!data) return null;
    const set = new Set(data.words);
    const categories = new Map<string, WordCategory>();
    for (const [label, list] of Object.entries(data.categories) as [WordCategory, string[]][]) {
      for (const w of list) if (!categories.has(w)) categories.set(w, label);
    }
    return {
      words: data.words,
      isWord: (word: string) => set.has(word.toUpperCase()),
      categories,
      mythics: data.mythics,
      qWords: data.qWords,
      doubledUltraRares: data.doubledUltraRares,
    };
  }, [data]);
  return { api, words };
}
