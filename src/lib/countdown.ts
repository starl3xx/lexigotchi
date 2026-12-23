/** Time left, as the game writes it: `12h 34m 05s`. Never below zero. */
export function formatCountdown(ms: number): string {
  const clamped = Math.max(0, ms);
  const h = Math.floor(clamped / 3.6e6);
  const m = Math.floor((clamped % 3.6e6) / 6e4);
  const sec = Math.floor((clamped % 6e4) / 1000);
  return `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
}
