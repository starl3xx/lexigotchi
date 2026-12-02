/**
 * Every time the operator console shows, in the zone of the DEVICE it is open on, with that zone's
 * short name beside it (the owner, 2026-11-28: "the sets tab (and anywhere else on /admin) needs
 * to use my timezone, not UTC, so I don't get confused").
 *
 * The console showed UTC ("Nov 24, 19:05 UTC"), while its two time fields (the Sets tab's reveal
 * and release) have always been typed on the operator's own clock: a time typed as 2:00 PM was
 * shown back as 20:00. Now a time reads the same wherever the console shows it or asks for it.
 *
 * - **The device's zone, never a zone written here.** The repository is public, and an operator
 *   who travels is on the clock in front of them. Every function takes a zone only so a test can
 *   name one.
 * - **The zone's name is always printed** ("CST", "GMT+1"): a bare "2:00 PM" is the confusion this
 *   was written to end.
 * - **Built from parts,** so the text has plain spaces and one shape on every engine (some put a
 *   narrow no-break space before "PM").
 * - **What stays UTC:** the game's DAY (a jackpot day, a day bucket in a chart) is a UTC day; this
 *   says when it starts on the device's clock (`UtcClock`). And nothing that LEAVES the console is
 *   touched: a `cast` command, the Safe JSON, a broadcast's text.
 *
 * tests/admin-time.test.tsx holds the formats, and that no file of the console prints a UTC time
 * of its own.
 */

type Instant = string | number | Date | null | undefined;

function parts(at: Date, opts: Intl.DateTimeFormatOptions, zone?: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-US", { ...opts, timeZone: zone }).formatToParts(at)) if (p.type !== "literal") out[p.type] = p.value;
  return out;
}

const toDate = (at: Instant): Date | null => {
  if (at === null || at === undefined || at === "") return null;
  const d = at instanceof Date ? at : new Date(at);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** "Nov 28, 2:00 PM CST": a moment, on the device's clock. "–" for none. */
export function when(at: Instant, zone?: string): string {
  const d = toDate(at);
  if (!d) return "–";
  const p = parts(d, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" }, zone);
  return `${p.month} ${p.day}, ${p.hour}:${p.minute} ${p.dayPeriod} ${p.timeZoneName}`;
}

/** "Nov 28": the day a moment falls on, on the device's clock. "–" for none. */
export function dayOf(at: Instant, zone?: string): string {
  const d = toDate(at);
  if (!d) return "–";
  const p = parts(d, { month: "short", day: "numeric" }, zone);
  return `${p.month} ${p.day}`;
}

/** "2026-11-28": the day a moment falls on, on the device's clock, as a date field's value. */
export function dateValueOf(at: Instant, zone?: string): string {
  const d = toDate(at);
  if (!d) return "";
  const p = parts(d, { year: "numeric", month: "2-digit", day: "2-digit" }, zone);
  return `${p.year}-${p.month}-${p.day}`;
}

/** The device's zone, short: "CST". For a field's hint ("your time (CST)"). */
export function zoneName(now: Instant = Date.now(), zone?: string): string {
  return parts(toDate(now) ?? new Date(), { hour: "numeric", timeZoneName: "short" }, zone).timeZoneName ?? "";
}

/**
 * A clock time that is fixed in UTC (a cron's "00:05", the start of the game's day), as it falls on
 * the device's clock TODAY: "6:05 PM CST". Today, because daylight saving moves it by an hour.
 */
export function clockOf(utc: string, now: Instant = Date.now(), zone?: string): string {
  const [h, m] = utc.split(":").map(Number);
  const base = toDate(now) ?? new Date();
  const at = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h, m));
  const p = parts(at, { hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" }, zone);
  return `${p.hour}:${p.minute} ${p.dayPeriod} ${p.timeZoneName}`;
}

/**
 * A text the server wrote with a moment in it ("…until 2026-11-29T00:15:00.000Z."): the same text
 * with each moment on the device's clock. The server can't know the device's zone, so it sends the
 * moment as it is and the console says it here.
 */
export function localized(text: string, zone?: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z/g, (iso) => when(iso, zone));
}

/**
 * A fixed UTC clock time in a sentence, on the device's clock, with the UTC value in its tooltip
 * (Vercel's cron table and the runbook are in UTC, so an operator can still match the two).
 */
export function UtcClock({ at }: { at: string }) {
  return <time title={`${at} UTC`}>{clockOf(at)}</time>;
}
