/**
 * Opening Night's hour (the owner, 2026-12-22; decisions.md #141), for the closed game's pages
 * (lib/site `PRELAUNCH`) and the console's count of players since then (lib/admin/playersData). The hour opens nothing by itself: the game opens when the build without
 * `NEXT_PUBLIC_PRELAUNCH` goes live. If the hour moves, change both lines here.
 */
export const OPENS_AT_MS = Date.parse("2026-12-23T03:00:00Z");
export const OPENS_LABEL = "December 22 at 9:00pm CST (03:00 UTC on December 23)";
