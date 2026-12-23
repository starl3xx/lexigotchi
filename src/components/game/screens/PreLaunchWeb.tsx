"use client";
/**
 * PreLaunchWeb — the closed game's page for everyone who is not in Farcaster (decisions.md #138): a
 * browser, on a phone or a desktop, or a wallet's own browser. Any wallet plays Lexigotchi, so nothing
 * here asks for Farcaster: follow on X to hear when it opens, see a word as a card, read the four
 * steps, tell a friend. `PreLaunchScreen` picks this or its own Farcaster checklist.
 *
 * Like PreLaunchScreen it renders OUTSIDE GameProvider: no `useGame`, `useShare`, or game Toaster. A
 * browser needs none of them, so every action here is a plain link.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { CLAIMABLE, FREE_DAILIES, FREE_PACK, FREE_TO_START, HOW_IT_WORKS } from "@/lib/howItWorks";
import { xIntentUrl } from "@/lib/showcase";
import { DOCS_URL, SITE_URL, X_HANDLE } from "@/lib/site";
import { Lockup } from "../../brand/Lockup";
import { OpeningCountdown } from "../../OpeningCountdown";
import { TileWord } from "../TileCharacter";
import { FarcasterArch, XLogo } from "../ui/icons";
import { SHARE_TEXT } from "./prelaunchShare";

const FOLLOW_URL = `https://x.com/intent/follow?screen_name=${X_HANDLE}`;

function castUrl(): string {
  const url = new URL("https://farcaster.xyz/~/compose");
  url.searchParams.set("text", SHARE_TEXT);
  url.searchParams.append("embeds[]", `${SITE_URL}/play`);
  return url.toString();
}

/** A link drawn as the game's button (primitives' Button is a <button>). */
function LinkButton({ href, tone, children }: { href: string; tone: "primary" | "ghost"; children: ReactNode }) {
  const away = href.startsWith("http");
  return (
    <a
      href={href}
      {...(away ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`press inline-flex select-none items-center justify-center gap-2 rounded-xl border-[3px] border-ink px-4 py-3 font-display text-base font-extrabold sm:px-5 [--sh:3px] [box-shadow:3px_3px_0_#1b1714] ${
        tone === "primary" ? "bg-candy-deep text-paper" : "bg-card text-ink"
      }`}
    >
      {children}
    </a>
  );
}

export function PreLaunchWeb() {
  return (
    <div className="tabletop-surface fixed inset-0 z-50 overflow-y-auto overflow-x-clip">
      <header className="border-b-[3px] border-ink bg-paper-dark/70">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2.5 sm:px-8">
          <Link href="/" className="min-w-0 shrink" aria-label="Lexigotchi home">
            <Lockup alive height={30} />
          </Link>
          <a href={DOCS_URL} className="shrink-0 py-2 text-sm font-medium hover:text-candy">
            How to play
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-[max(3rem,env(safe-area-inset-bottom))] pt-8 sm:px-8 lg:pt-16">
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
          <div>
            <h1 className="font-display text-5xl font-extrabold leading-[1.05] tracking-tight lg:text-6xl">Coming soon</h1>
            <OpeningCountdown className="mt-5" />
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink/70 sm:text-lg">
              The beta is closed, and the real game is about to open on Base: collect little letter characters, raise them, and spell
              words nobody else can own. {CLAIMABLE} words at launch, one owner each.
            </p>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-ink/70 sm:text-lg">
              When it opens, any wallet can play, right here on the web. It runs inside Farcaster and the Base App too.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <LinkButton href={FOLLOW_URL} tone="primary">
                <XLogo size={18} aria-hidden /> Follow on X
              </LinkButton>
              <LinkButton href="/#preview-cards" tone="ghost">
                Try a word
              </LinkButton>
            </div>
          </div>

          <section className="cel rounded-2xl bg-wash-gold p-5 sm:p-8" aria-labelledby="prelaunch-free">
            {/* one word, drawn twice: a tile's size is a number, so each width has its own */}
            <div className="char-stage flex items-end justify-center py-3 sm:hidden">
              <TileWord word="early" upper={[false, false, false, false, false]} detail="full" size={50} />
            </div>
            <div className="char-stage hidden items-end justify-center py-4 sm:flex">
              <TileWord word="early" upper={[false, false, false, false, false]} detail="full" size={84} watch />
            </div>
            <h2 id="prelaunch-free" className="mt-3 font-display text-2xl font-extrabold">
              Your first {FREE_TO_START} letters are free
            </h2>
            <p className="mt-2 leading-relaxed text-ink/70">
              When the game opens, link Farcaster, X, or a Coinbase-verified wallet. You get a pack of {FREE_PACK}, plus{" "}
              {FREE_DAILIES} free daily letters.
            </p>
          </section>
        </div>

        <section className="mt-12 lg:mt-16" aria-labelledby="prelaunch-how">
          <h2 id="prelaunch-how" className="font-display text-3xl font-extrabold tracking-tight">
            How it works
          </h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((s) => (
              <li key={s.n} className="cel rounded-2xl bg-card p-5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-sm font-medium">
                    {s.n}
                  </span>
                  <h3 className="font-display text-lg font-extrabold leading-tight lg:text-base">{s.title}</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-ink/70">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-12 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between lg:mt-16" aria-labelledby="prelaunch-tell">
          <h2 id="prelaunch-tell" className="font-display text-2xl font-extrabold">
            Tell a friend
          </h2>
          <div className="flex flex-wrap gap-3">
            <LinkButton href={xIntentUrl(SHARE_TEXT, `${SITE_URL}/play`)} tone="ghost">
              <XLogo size={18} aria-hidden /> Post on X
            </LinkButton>
            <LinkButton href={castUrl()} tone="ghost">
              <FarcasterArch size={18} /> Cast
            </LinkButton>
          </div>
        </section>
      </main>
    </div>
  );
}
