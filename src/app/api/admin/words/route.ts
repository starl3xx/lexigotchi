/**
 * /api/admin/words: the whole dictionary for the operator console (decisions.md #111). The browser
 * carries no word list, and the console's chunks are public files like the game's, so the console
 * asks for its list here: every word (held ones too: the console plans them), each word's
 * provenance label, and the Supply tab's lists. GATED on the server like Players and Dictionary
 * (lib/admin/serverAuth.ts) and never cached, because the list holds the words held back for sets.
 */
import { NextResponse } from "next/server";
import { checkAdmin, refusalBody } from "@/lib/admin/serverAuth";
import { WORDS, isWord } from "@/lib/dictionary";
import { DOUBLED_ULTRA_RARES, MYTHICS, Q_WORDS } from "@/lib/ranking";
import { wordCategoryMap } from "@/lib/admin/dictionaryPlanCheck";
import type { WordCategory } from "@/lib/admin/dictionaryPlan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

export interface AdminWordsPayload {
  ok: true;
  /** Every dictionary word, A to Z. */
  words: string[];
  /** The dictionary's words by provenance label; each word under one label at most. */
  categories: Partial<Record<WordCategory, string[]>>;
  /** The Mythic words, rarest first. */
  mythics: string[];
  /** The words with a Q. */
  qWords: string[];
  /** The words that hold one of the four scarcest letters twice. */
  doubledUltraRares: string[];
}

export async function GET(req: Request) {
  const who = await checkAdmin(req);
  if (!who.ok) return NextResponse.json(refusalBody(who), { status: who.status, headers: NO_STORE });
  const categories: Partial<Record<WordCategory, string[]>> = {};
  for (const [word, label] of wordCategoryMap()) if (isWord(word)) (categories[label] ??= []).push(word);
  const body: AdminWordsPayload = {
    ok: true,
    words: [...WORDS].sort(),
    categories,
    mythics: [...MYTHICS],
    qWords: [...Q_WORDS],
    doubledUltraRares: [...DOUBLED_ULTRA_RARES],
  };
  return NextResponse.json(body, { headers: NO_STORE });
}
