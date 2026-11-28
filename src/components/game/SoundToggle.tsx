"use client";
/**
 * The sound switch (decisions.md #49, part 4). Off until the player turns it on, kept per browser.
 * Two sizes: the card (in More, and in the profile, because the desktop rail has no More), and a
 * small one under the envelope, where the sounds are. Both are the game's own switch (controls).
 * Renders nothing in a build with no sounds (lib/sound `SOUND_READY`).
 */
import { useSound } from "./useSound";
import { Switch } from "./controls";
import { SpeakerHigh, SpeakerSlash } from "./ui/icons";

export function SoundToggle({ compact = false }: { compact?: boolean }) {
  const { ready, on, set } = useSound();
  if (!ready) return null;

  // A switch, in both sizes (decisions.md #66, part 5): sound is a setting that takes effect at
  // once. Its change event comes from the tap itself, which is what turning sound on needs.
  if (compact) {
    return (
      <label className="mx-auto mt-1 flex w-fit cursor-pointer items-center gap-2 text-xs font-medium text-ink/70">
        <Switch checked={on} onChange={(e) => set(e.target.checked)} />
        Sound
      </label>
    );
  }

  return (
    <div className="cel rounded-2xl bg-card p-4">
      <label className="flex cursor-pointer items-start gap-3">
        <Switch checked={on} onChange={(e) => set(e.target.checked)} />
        <span className="min-w-0">
          <span className="flex items-center gap-2 font-display font-extrabold">
            {on ? <SpeakerHigh weight="fill" className="text-teal-ink" /> : <SpeakerSlash weight="bold" className="text-ink/40" />}
            Sound
          </span>
          <span className="mt-1 block text-xs leading-relaxed text-ink/70">Your mail makes a little noise: paper, a stamp, a tile for each letter, and a bell for a rare one.</span>
        </span>
      </label>
    </div>
  );
}
