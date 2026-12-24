"use client";
/**
 * The gift card's list: wallets, players' names, or both, with players offered while a name is typed.
 * Picking one writes "@name" and starts the next line; a name two players share writes that player's
 * wallet instead, so the list says exactly who. What the list means is `resolveRecipients`
 * (lib/admin/giftFaces): this only helps type it.
 */
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { entryAt, playersNamed, suggestPlayers, type GiftPlayer } from "@/lib/admin/giftFaces";
import { shortAddr } from "@/lib/admin/format";
import { Field } from "./ui";

export const playerLabel = (p: GiftPlayer) => (p.name ?? p.xUsername ? `@${p.name ?? p.xUsername}` : shortAddr(p.address));

/** What to write in a list for this player: their name when it is theirs alone, else their wallet. */
export function entryFor(players: readonly GiftPlayer[], p: GiftPlayer): string {
  const name = p.name ?? p.xUsername;
  return name && playersNamed(players, name).length === 1 ? `@${name}` : p.mainWallet;
}

export function RecipientBox({
  value,
  onChange,
  players,
  disabled,
  invalid,
  hint,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Null while they aren't known: nothing is offered. */
  players: readonly GiftPlayer[] | null;
  disabled: boolean;
  invalid: boolean;
  hint: string;
}) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  /** Where the caret goes once a picked name is on the page. A new object each pick: one that changes no text still moves it. */
  const [goTo, setGoTo] = useState<{ caret: number } | null>(null);
  const [caret, setCaret] = useState(0);
  const [offering, setOffering] = useState(false);
  const [active, setActive] = useState(0);
  const entry = entryAt(value, Math.min(caret, value.length));
  const offers = useMemo(() => (players && offering && !disabled ? suggestPlayers(players, entry.typed) : []), [players, offering, disabled, entry.typed]);
  const at = Math.min(active, offers.length - 1);

  useLayoutEffect(() => {
    if (!goTo) return;
    box.current?.setSelectionRange(goTo.caret, goTo.caret);
    setCaret(goTo.caret);
  }, [goTo]);

  const pick = (p: GiftPlayer) => {
    if (!players) return;
    const written = `${entryFor(players, p)}\n`;
    const rest = value.slice(entry.end).replace(/^\n/, "");
    setGoTo({ caret: entry.start + written.length });
    setOffering(false);
    setActive(0);
    onChange(value.slice(0, entry.start) + written + rest);
  };

  return (
    <div className="relative">
      <Field label="Players or wallets" hint={hint}>
        <textarea
          ref={box}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            setCaret(e.target.selectionStart);
            setOffering(true);
            setActive(0);
            onChange(e.target.value);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onClick={() => setOffering(true)}
          onBlur={() => setOffering(false)}
          onKeyDown={(e) => {
            if (offers.length === 0 || e.nativeEvent.isComposing) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") setActive((at + (e.key === "ArrowDown" ? 1 : offers.length - 1)) % offers.length);
            else if (e.key === "Enter") pick(offers[at]);
            else if (e.key === "Escape") setOffering(false);
            else return;
            e.preventDefault();
          }}
          rows={5}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          aria-autocomplete="list"
          aria-controls={offers.length ? id : undefined}
          aria-activedescendant={offers.length ? `${id}-${at}` : undefined}
          placeholder={"@name\n0x…"}
          className={`w-full rounded-xl border-[3px] ${invalid ? "border-candy" : "border-ink"} bg-card px-3 py-2 font-mono text-xs outline-none focus:bg-paper-dark/40`}
        />
      </Field>
      {offers.length > 0 && (
        <ul id={id} role="listbox" aria-label="Players" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border-[3px] border-ink bg-card">
          {offers.map((p, i) => (
            <li
              key={p.address}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === at}
              // Before the box loses focus, which would close the list first.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              onMouseMove={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-xs ${i === at ? "bg-paper-dark" : ""}`}
            >
              {p.pfpUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.pfpUrl} alt="" className="h-5 w-5 shrink-0 rounded-full border-2 border-ink object-cover" />
              ) : (
                <span className="h-5 w-5 shrink-0 rounded-full border-2 border-ink bg-paper-dark" />
              )}
              <span className="min-w-0 truncate font-bold">{playerLabel(p)}</span>
              {p.xUsername && p.xUsername !== p.name && p.name && <span className="min-w-0 truncate text-ink/50">@{p.xUsername} on X</span>}
              <span className="ml-auto shrink-0 font-mono text-[11px] text-ink/50">{shortAddr(p.mainWallet)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
