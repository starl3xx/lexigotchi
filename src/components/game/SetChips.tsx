"use client";
/**
 * The Sets filter (the owner, 2026-11-28: "Spell tab needs ... ability to filter by Sets. Likewise,
 * Dictionary needs Sets filter"): one chip per set, on Spell and in the Dictionary.
 *
 * - A chip shows the set's name and how many of its words the list would show. A tap shows only
 *   that set's words; a tap on the chosen chip (it carries an ×) shows every word again. There is
 *   no "All" chip: the rarity row above already starts with one, and a second would read as the same.
 * - A chip with nothing to show can't be chosen, but **the chosen chip is never disabled**, so a
 *   chosen set can always be let go of.
 * - **No row at all while the sets aren't known, or when there are none** (useSets: unknown is not
 *   "none"). The screens take the chosen set from what is offered (sets.ts `chosenSet`), so a set
 *   that is no longer offered filters nothing.
 */
import type { ShownSet } from "./sets";
import { Pill } from "./primitives";
import { X } from "./ui/icons";

export function SetChips({
  sets,
  counts,
  chosen,
  onChoose,
}: {
  /** The sets to offer, in order (sets.ts `filterSets`). */
  sets: readonly ShownSet[];
  /** How many words each set would show, by its id. */
  counts: ReadonlyMap<number, number>;
  /** The chosen set's id, or null. */
  chosen: number | null;
  onChoose: (id: number | null) => void;
}) {
  if (sets.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sets">
      <span className="mr-0.5 text-xs text-ink/70">Sets</span>
      {sets.map((s) => {
        const on = chosen === s.id;
        const n = counts.get(s.id) ?? 0;
        return (
          <button
            key={s.id}
            onClick={() => onChoose(on ? null : s.id)}
            disabled={!on && n === 0}
            aria-pressed={on}
            title={on ? "Show every word" : undefined}
            className="group round-btn max-w-full rounded-full disabled:opacity-40"
          >
            <Pill className={on ? "bg-ink text-paper" : "bg-card transition-colors group-hover:bg-paper-dark"}>
              <span className="min-w-0 truncate">{s.name}</span>
              <span className={on ? "text-paper/70" : "text-ink/70"}>·{n.toLocaleString("en-US")}</span>
              {on && <X weight="bold" size={11} aria-hidden />}
            </Pill>
          </button>
        );
      })}
    </div>
  );
}
