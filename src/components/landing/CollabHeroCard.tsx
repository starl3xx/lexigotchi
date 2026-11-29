"use client";
/**
 * The collab pitch hero card (./CollabPage): one full-size, interactive card that turns between
 * the live front and the rendered back using the game's own CardTurn (cards/CardTurn).
 *
 * The illustration disclaimer stays first inside the `<figure>` so nobody meets the card before
 * the label (decisions.md, "The collab pitch page").
 */
import { useEffect, useState, type ReactNode } from "react";
import { CardTurn } from "@/components/cards/CardTurn";
import { COLLAB_TIER } from "@/lib/rarity";

export function CollabHeroCard({
  hero,
  disclaimer,
  backSrc,
  front,
  back,
}: {
  /** The hero word on the card (UPPERCASE). */
  hero: string;
  /** The disclaimer label shown first above the card. */
  disclaimer: string;
  /** Back image path, preloaded gently after mount so the first flip is instant. */
  backSrc: string;
  /** Live card front (rendered by the server page so SceneFrame stays in CollabPage.tsx). */
  front: ReactNode;
  /** Back image element. */
  back: ReactNode;
}) {
  const [flipped, setFlipped] = useState(false);

  // Preload the back picture after initial paint so the first flip shows immediately.
  useEffect(() => {
    const t = window.setTimeout(() => {
      new Image().src = backSrc;
    }, 800);
    return () => window.clearTimeout(t);
  }, [backSrc]);

  return (
    <figure className="m-0 flex flex-col gap-4">
      {/* First child so nobody meets the card before the label. */}
      <figcaption className="rounded-xl border-2 border-ink/70 bg-tileFace px-4 py-2.5 text-xs leading-relaxed text-ink sm:text-sm">
        {disclaimer}
      </figcaption>
      <CardTurn
        name={hero}
        tier={COLLAB_TIER}
        framed
        className="card-stand w-full"
        flipped={flipped}
        onFlip={setFlipped}
        front={front}
        back={back}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-ink/70">
          {flipped
            ? "The back: your name on every card of the set, in the same two colors."
            : "The front: your colors on the frame, the wall, and the tiles, and your mark in a seal."}
        </p>
        <div
          role="group"
          aria-label="Card side"
          className="inline-flex shrink-0 rounded-xl border-2 border-ink bg-paper p-0.5 text-xs font-medium shadow-[2px_2px_0_#1b1714]"
        >
          <button
            type="button"
            aria-pressed={!flipped}
            onClick={() => setFlipped(false)}
            className={`rounded-lg px-3 py-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy ${
              !flipped ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"
            }`}
          >
            Front
          </button>
          <button
            type="button"
            aria-pressed={flipped}
            onClick={() => setFlipped(true)}
            className={`rounded-lg px-3 py-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-candy ${
              flipped ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"
            }`}
          >
            Back
          </button>
        </div>
      </div>
    </figure>
  );
}
