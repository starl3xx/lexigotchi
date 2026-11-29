/**
 * A $WORD amount as players read it: "2.40M", "96.3K", "512". One formatter for the game's screens
 * (re-exported by components/game/state) and for pictures drawn on the server (the earnings share
 * card, app/e), which can't import the client store.
 */
export function fmtWord(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return `${Math.round(n)}`;
}

/**
 * A $WORD amount to the tenth, for the top bar's balance: "85.4M", "1.2B", "950.0K", "512". The
 * owner, 2026-11-28: "we should round values to the tenth like we do in LHAW" (Let's Have A Word
 * keeps the ".0": "5.0M"). Only the bar uses it: `fmtWord` also sets the prices a player pays and
 * the server's pictures, which keep their two places.
 *
 * A value that rounds up to a thousand of its unit moves to the next one ("1.0M", never "1000.0K").
 */
export function fmtWordTenth(n: number): string {
  if (!Number.isFinite(n)) return "–";
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const units: [number, string][] = [
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
    [1, ""],
  ];
  // the largest unit the amount reaches; if it rounds up to a thousand of it, one of the next unit up
  for (let i = 0; i < units.length; i++) {
    const [size, name] = units[i];
    if (a < size && i < units.length - 1) continue;
    const r = name ? Math.round((a / size) * 10) / 10 : Math.round(a);
    if (r >= 1000 && i > 0) return `${sign}1.0${units[i - 1][1]}`;
    return name ? `${sign}${r.toFixed(1)}${name}` : `${sign}${r}`;
  }
  return `${sign}${Math.round(a)}`;
}

/**
 * A dollar amount read at a glance, for "about" figures: "$4.20", "$420", "$1.2K", "$3.4M". The
 * $WORD page and Today's pots share it. Unknown (or not a number) is an en dash, never "$0".
 */
export function fmtUsdShort(usd: number | null | undefined): string {
  if (usd == null || !Number.isFinite(usd)) return "–";
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(1)}M`;
  if (usd >= 1e3) return `$${(usd / 1e3).toFixed(1)}K`;
  return `$${usd.toFixed(usd < 10 ? 2 : 0)}`;
}
