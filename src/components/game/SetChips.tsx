"use client";
/**
 * The Sets filter (the owner, 2026-11-28: "Spell tab needs ... ability to filter by Sets. Likewise,
 * Dictionary needs Sets filter"): one chip per set, on Spell and in the Dictionary.
 *
 * - A chip shows the set's name and how many of its words the list would show. A tap shows only
 *   that set's words; a tap on the chosen chip (it carries an ×) shows every word again. There is
 *   no "All" chip: the rarity row above already starts with one, and a second would read as the same.
 * - **A collab set's chip carries its logo on the left**, as a rarity's chip carries its mark
 *   (starl3xx, 2026-11-30: "themed set pills should have their logo inside on the left, like the
 *   rarity icons"). The logo is the set's stamp, the partner's mark AS SUPPLIED: only ever scaled,
 *   never tinted (.claude/rules/collab.md). So it stands on a small disc of paper, as it stands in
 *   its seal on a card, and reads the same on the chosen (ink) chip as on a paper one. A set with
 *   no stamp has no mark (a plain set has no logo to show).
 * - A chip with nothing to show can't be chosen, but **the chosen chip is never disabled**, so a
 *   chosen set can always be let go of. A disabled chip fades its words, never its logo
 *   (`keepMarks`: starl3xx, 2026-11-30, "Full-strength logo").
 * - The row is a `ChipRow` labelled "Sets"; the Dictionary's scrolls sideways on a phone (`scroll`).
 * - **No row at all while the sets aren't known, or when there are none** (useSets: unknown is not
 *   "none"). The screens take the chosen set from what is offered (sets.ts `chosenSet`), so a set
 *   that is no longer offered filters nothing.
 */
import type { ShownSet } from "./sets";
import { ChipCount, ChipRow, FilterChip } from "./controls";
import { X } from "./ui/icons";

export function SetChips({
  sets,
  counts,
  chosen,
  onChoose,
  scroll = false,
  labelClassName,
}: {
  /** The sets to offer, in order (sets.ts `filterSets`). */
  sets: readonly ShownSet[];
  /** How many words each set would show, by its id. */
  counts: ReadonlyMap<number, number>;
  /** The chosen set's id, or null. */
  chosen: number | null;
  onChoose: (id: number | null) => void;
  /** One line that scrolls sideways on a phone (`ChipRow`). */
  scroll?: boolean;
  /** The label's class, to line its chips up with the rows above. */
  labelClassName?: string;
}) {
  if (sets.length === 0) return null;
  return (
    <ChipRow label="Sets" scroll={scroll} labelClassName={labelClassName}>
      {sets.map((s) => {
        const on = chosen === s.id;
        const n = counts.get(s.id) ?? 0;
        const stamp = s.collab?.stamp;
        return (
          <FilterChip
            key={s.id}
            active={on}
            onClick={() => onChoose(on ? null : s.id)}
            disabled={!on && n === 0}
            keepMarks
            title={on ? "Show every word" : undefined}
            className="max-w-full"
          >
            {stamp && <SetLogo src={stamp} />}
            <span className="min-w-0 truncate">{s.name}</span>
            <ChipCount n={n} active={on} />
            {on && <X weight="bold" size={11} aria-hidden />}
          </FilterChip>
        );
      })}
    </ChipRow>
  );
}

/**
 * A set's logo in its chip: the stamp, scaled to fit inside a paper disc (its width at most the
 * square inside the circle, so no corner of the mark is ever cut). Beside the set's name, so it is
 * decorative to a screen reader.
 */
function SetLogo({ src }: { src: string }) {
  return (
    <span aria-hidden className="grid size-[18px] flex-none place-items-center rounded-full bg-paper ring-1 ring-ink/25">
      {/* eslint-disable-next-line @next/next/no-img-element -- a served stamp, drawn as it is */}
      <img src={src} alt="" width={13} height={13} loading="lazy" decoding="async" draggable={false} className="size-[13px] object-contain" />
    </span>
  );
}
