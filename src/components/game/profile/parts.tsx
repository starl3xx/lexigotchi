"use client";
/**
 * The profile's shared shapes (decisions.md #68). A part is ruled from the one above it, never
 * boxed: the sheet is already the box (decisions.md #66: the interface is flat, ruled where it
 * needs a line). Every account, wallet, and way of reaching the player is one ROW: a round icon,
 * a name, one line of status, and one action on the right; anything more (a form, a choice, a
 * note) sits under it, in line with the name.
 *
 * One kind of control for each job: a button starts something (Link, Sign in, Verify, Add email,
 * Turn on); an underlined word changes or undoes (`Quiet`: Unlink, Change, Disconnect); a teal
 * tick says it is done (`Done`); a switch, tick box, or radio button is a setting (controls.tsx).
 */
import { Children, forwardRef, type ReactNode } from "react";
import { CheckCircle } from "../ui/icons";

/** One part of the profile, with its anchor (`profile-<id>`) for a link that lands on it. */
export const Section = forwardRef<HTMLElement, { id: string; title: string; sub?: ReactNode; children: ReactNode }>(function Section(
  { id, title, sub, children },
  ref,
) {
  return (
    <section ref={ref} id={`profile-${id}`} aria-labelledby={`profile-${id}-title`} className="scroll-mt-2 border-t-2 border-ink/15 pb-2 pt-4">
      <h3 id={`profile-${id}-title`} className="font-display text-base font-extrabold">
        {title}
      </h3>
      {sub && <p className="text-xs text-ink/70">{sub}</p>}
      <div className="mt-1">{children}</div>
    </section>
  );
});

export function Row({
  icon,
  iconBg = "bg-card",
  name,
  tag,
  detail,
  action,
  children,
}: {
  icon: ReactNode;
  iconBg?: string;
  name: ReactNode;
  tag?: ReactNode;
  detail?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="py-2.5">
      <div className="flex items-center gap-3">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-ink ${iconBg}`}>{icon}</span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-medium">
            {name}
            {tag}
          </div>
          {detail && <div className="mt-0.5 text-xs text-ink/70">{detail}</div>}
        </div>
        {action && <div className="flex shrink-0 flex-col items-end gap-1">{action}</div>}
      </div>
      {/* Only when something is under the row (a note, a form, a choice), never an empty gap. */}
      {Children.toArray(children).length > 0 && <div className="mt-2 pl-11">{children}</div>}
    </div>
  );
}

/** An underlined word: change or undo. */
export function Quiet({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="text-xs font-medium text-ink/70 underline disabled:opacity-50">
      {children}
    </button>
  );
}

/** Done, nothing to do: a teal tick and a word. */
export function Done({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-1 text-xs font-medium text-teal-ink">
      <CheckCircle weight="fill" /> {children}
    </span>
  );
}

/** A refusal or a failure, said where it happened. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mt-2 text-xs font-medium text-candy-ink">
      {children}
    </p>
  );
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
