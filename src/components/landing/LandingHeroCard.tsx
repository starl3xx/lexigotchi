"use client";
/**
 * The landing page hero card (./LandingPage): an interactive 3D-turning card using the game's own
 * CardTurn, SceneFrame, and engraved server back (`/s/<word>/back`), paired with a preset switcher
 * across live card faces and rarity tiers. Keeps zero wallet imports so `/` stays lightweight.
 */
import { useEffect, useState, type ReactNode } from "react";
import { CardTurn } from "@/components/cards/CardTurn";
import { SceneFrame } from "@/components/scenes/SceneFrame";
import type { Gild } from "@/components/game/TileCharacter";
import { NO_COLLAB, tierWith } from "@/lib/rarity";
import type { SceneId } from "@/lib/scenes";
import { showcaseBackPath, showcaseWordText } from "@/lib/showcase";

export interface HeroPreset {
  word: string;
  scene: SceneId;
  faceName: string;
  upper: boolean[];
  gild: Gild;
}

export function LandingHeroCard({
  presets,
  initialFront,
}: {
  presets: readonly HeroPreset[];
  /** Server-rendered initial front (<SceneFrame ... watch />) for instant SSR paint. */
  initialFront: ReactNode;
}) {
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const preset = presets[idx] ?? presets[0];
  const tier = tierWith(preset.word, NO_COLLAB);
  const text = showcaseWordText(preset.word, preset.upper);
  const backSrc = showcaseBackPath(text, preset.gild || undefined);

  // Preload the active back gently after paint so the first turn is instant.
  useEffect(() => {
    const t = window.setTimeout(() => {
      new Image().src = backSrc;
    }, 800);
    return () => window.clearTimeout(t);
  }, [backSrc]);

  const front =
    idx === 0 && !flipped ? (
      initialFront
    ) : (
      <SceneFrame
        scene={preset.scene}
        word={preset.word}
        upper={preset.upper}
        tier={tier}
        gild={preset.gild}
        watch
        animated={!flipped}
      />
    );

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="w-full" style={{ "--card-sx": "8px", "--card-sy": "8px" } as React.CSSProperties}>
        <CardTurn
          name={preset.word}
          tier={tier}
          framed
          className="card-stand w-full"
          flipped={flipped}
          onFlip={setFlipped}
          front={front}
          back={
            // eslint-disable-next-line @next/next/no-img-element -- engraved 16:9 card back rendered by /s/<word>/back
            <img
              src={backSrc}
              width={1200}
              height={675}
              decoding="async"
              alt={`The back of ${text}’s card.`}
              className="block h-full w-full"
              draggable={false}
            />
          }
        />
      </div>

      {/* Side switcher + caption */}
      <div className="flex w-full items-center justify-between gap-3">
        <p className="min-w-0 text-xs text-ink/70 sm:text-sm">
          {/* the first card is the rarest word on offer; the house card (words can't be read) is no such word */}
          {idx === 0 && tier === "Mythic" ? (
            <>
              The rarest word: <span className="font-medium text-ink">{preset.word}</span>
            </>
          ) : (
            <>
              <span className="font-medium text-ink">{preset.word}</span> · {tier} · {preset.faceName}
            </>
          )}
        </p>
        <div
          role="group"
          aria-label="Hero card side"
          className="inline-flex shrink-0 rounded-xl border-2 border-ink bg-card p-0.5 text-xs font-medium"
        >
          <button
            type="button"
            aria-pressed={!flipped}
            onClick={() => setFlipped(false)}
            className={`rounded-lg px-3 py-1 transition-colors ${!flipped ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"}`}
          >
            Front
          </button>
          <button
            type="button"
            aria-pressed={flipped}
            onClick={() => setFlipped(true)}
            className={`rounded-lg px-3 py-1 transition-colors ${flipped ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"}`}
          >
            Back
          </button>
        </div>
      </div>

      {/* Live face + word switcher across all 5 rarity tiers (single swipeable row on narrow phones so the hero CTA stays above the fold) */}
      <div
        role="group"
        aria-label="Featured cards"
        className="-mx-1 flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto overflow-y-hidden px-1 py-1 sm:flex-wrap sm:justify-center sm:overflow-visible"
      >
        {presets.map((p, i) => {
          const active = i === idx;
          return (
            <button
              key={`${p.word}-${p.scene}`}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setIdx(i);
                setFlipped(false);
              }}
              className={`chip-bounce shrink-0 whitespace-nowrap rounded-full border-2 border-ink px-2.5 py-1 text-xs font-medium ${
                active ? "bg-ink text-paper" : "bg-card text-ink/70 hover:text-ink"
              }`}
            >
              {p.word} <span className={active ? "text-paper/70" : "text-ink/70"}>· {p.faceName}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
