/**
 * Our own mailbox (decisions.md #77, M-B): a post box on a post, its flag standing up while
 * something waits. Flat interface drawing (decisions.md #66): an even ink line on card paper, and
 * ink for "on". It faces left, so the flag stands at the top LEFT and the count at the top right
 * never covers it.
 *
 * The flag is ONE drawing turned about its foot: lying along the box (down) or standing (up). The
 * turn is a transition on that one group (globals.css, `.ib-flag`), so a flag going up moves, and a
 * page that loads with mail waiting shows it already up.
 */
export function MailboxGlyph({ size = 22, up }: { size?: number; up: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinejoin="round" strokeLinecap="round" className="ib-glyph text-ink">
      <g transform="translate(32 0) scale(-1 1)">
        <path d="M16 24.5V30.5" />
        <path d="M2.5 24.5V16A7 7 0 0 1 9.5 9H22.5A7 7 0 0 1 29.5 16V24.5Z" fill="var(--bg-card, #fbf4e3)" />
        <path d="M2.5 16A6.5 6.5 0 0 1 15.5 16V24.5" />
        <path d="M6.5 18.5H11.5" />
        {/* the flag: its pole's foot at 22.5, 14 on the box's side; down, it lies along the box toward the door */}
        <g className={`ib-flag ${up ? "is-up" : ""}`}>
          <path d="M22.5 14V2.5H29V7H22.5" fill={up ? "currentColor" : "var(--bg-card, #fbf4e3)"} />
        </g>
      </g>
    </svg>
  );
}
