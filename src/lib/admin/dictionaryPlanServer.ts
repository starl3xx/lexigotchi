/**
 * Server-only reads for the operator's private dictionary plan (`app_values`, migration 0026).
 *
 * Kept separate from `dictionaryPlan.ts` so client tabs and tests never pull the Postgres driver
 * into a browser bundle. Nothing here logs any word or bucket name.
 */
import { readValue } from "@/lib/db/appValues";
import {
  DICTIONARY_PLAN_KEY,
  EMPTY_DICTIONARY_PLAN,
  EMPTY_PITCH_AVAILABILITY,
  pitchAvailabilityOf,
  type DictionaryPlan,
  type PitchAvailability,
} from "./dictionaryPlan";
import { dictionaryPlanOf } from "./dictionaryPlanCheck";

const CACHE_TTL_MS = 15_000;

let cached: { at: number; plan: DictionaryPlan } | null = null;

/** Invalidate the short in-memory cache after an admin save (and in tests). */
export function forgetDictionaryPlan(): void {
  cached = null;
}

/**
 * Read the narrow pitch-page availability projection from `app_values`.
 * Fails safe to empty defaults when no database is configured or the read fails, so collab pitch
 * pages never error out and never leak private `themed` sets.
 */
export async function loadPitchAvailability(): Promise<PitchAvailability> {
  if (!process.env.DATABASE_URL) return EMPTY_PITCH_AVAILABILITY;
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return pitchAvailabilityOf(cached.plan);
  const stored = await readValue(DICTIONARY_PLAN_KEY);
  if (!stored.ok) return cached ? pitchAvailabilityOf(cached.plan) : EMPTY_PITCH_AVAILABILITY;
  const plan = stored.value ? dictionaryPlanOf(stored.value) : EMPTY_DICTIONARY_PLAN;
  cached = { at: Date.now(), plan };
  return pitchAvailabilityOf(plan);
}
