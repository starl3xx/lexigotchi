/**
 * The frame of the two legal pages, /terms and /privacy (decisions.md #96): the landing page's
 * header and footer, and one readable column.
 *
 * A server component with no wallet code, as the landing page is. Interface, in the design
 * language's terms (decisions.md #66): quiet paper and ink, Söhne throughout, headings extrabold,
 * reading text regular, secondary text `text-ink/70`. Nothing here moves.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { StaticLockup } from "@/components/brand/StaticLockup";
import { HELP_EMAIL, LEGAL_ENTITY, LEGAL_STATE } from "@/lib/legal";
import { PRELAUNCH } from "@/lib/site";

/** A link inside the text. */
export const LINK = "font-medium underline decoration-2 underline-offset-2 hover:text-candy";

/** The help address, as a link. */
export function Mail() {
  return (
    <a href={`mailto:${HELP_EMAIL}`} className={LINK}>
      {HELP_EMAIL}
    </a>
  );
}

/** A section with an anchor, so a reader (or the other page) can link straight to it. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-12 scroll-mt-24">
      <h2 className="font-display text-2xl font-extrabold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-4 leading-relaxed">{children}</div>
    </section>
  );
}

/** A list of separate items inside a section. */
export function List({ children }: { children: ReactNode }) {
  return <ul className="ml-5 list-disc space-y-2 marker:text-ink/40">{children}</ul>;
}

/** A term that starts a paragraph, as a label: medium, never bold. */
export function Lead({ children }: { children: ReactNode }) {
  return <span className="font-medium">{children} </span>;
}

/** A two-column table: what, and how long or how much. */
export function Table({ head, rows }: { head: readonly [string, string]; rows: readonly (readonly [ReactNode, ReactNode])[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-ink/15 text-left">
            <th className="py-2 pr-4 font-medium">{head[0]}</th>
            <th className="py-2 font-medium">{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([what, value], i) => (
            <tr key={i} className="border-b border-ink/10 align-top last:border-0">
              <td className="py-2 pr-4">{what}</td>
              <td className="py-2 text-ink/70">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LegalPage({ title, updated, intro, children }: { title: string; updated: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-screen min-h-[100dvh] overflow-x-clip">
      <header className="sticky top-0 z-30 border-b-2 border-ink/15 bg-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link href="/" className="min-w-0 shrink" aria-label="Lexigotchi home">
            <StaticLockup height={34} />
          </Link>
          <nav aria-label="Primary" className="flex shrink-0 items-center gap-4 text-sm font-medium sm:gap-6">
            <a href="/docs" className="hover:text-candy">
              Docs
            </a>
            <Link href="/play" prefetch={false} className="hover:text-candy">
              {PRELAUNCH ? "Coming soon" : "Play"}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[68ch] px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
        <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-ink/70">
          Last updated {updated}. Lexigotchi is operated by {LEGAL_ENTITY}. Write to <Mail /> about anything on this page: a person
          reads it.
        </p>
        <div className="mt-6 space-y-4 text-lg leading-relaxed">{intro}</div>
        {children}
      </main>

      <footer className="border-t-[3px] border-ink">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span className="text-ink/70">
            © {LEGAL_ENTITY}, a {LEGAL_STATE} limited liability company
          </span>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-2 font-medium text-ink/70">
            <Link href="/" className="hover:text-candy">
              Home
            </Link>
            <Link href="/terms" className="hover:text-candy">
              Terms of Service
            </Link>
            <Link href="/privacy" className="hover:text-candy">
              Privacy Policy
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
