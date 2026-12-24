/**
 * Pure version-comparison helper for the subtle "New update ready" refresh prompt.
 *
 * Both the browser bundle and `GET /api/version` read the build-time `NEXT_PUBLIC_BUILD_ID`
 * constant inlined by `next.config.mjs`. In local development it is empty so the notice stays
 * completely quiet.
 */
export const VERSION_FOCUS_THROTTLE_MS = 2 * 60_000;
export const VERSION_POLL_INTERVAL_MS = 10 * 60_000;

export function normalizeBuildId(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 128 ? trimmed : "";
}

/**
 * Returns the newer build ID when the server is serving a different non-empty build than this
 * browser loaded (and the player has not already dismissed that build in this tab session).
 */
export function detectNewerBuild(
  localBuildId: string,
  remoteBuildId: unknown,
  dismissedBuildId: string | null = null,
): string | null {
  const local = normalizeBuildId(localBuildId);
  const remote = normalizeBuildId(remoteBuildId);
  if (!local || !remote || local === remote) return null;
  if (dismissedBuildId && dismissedBuildId === remote) return null;
  return remote;
}
