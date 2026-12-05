"use client";
/**
 * What is in the mailbox (decisions.md #77): the same list in the panel that drops from the bar on
 * a computer and in the sheet on a phone.
 *
 * - **To do:** what waits for the player, worked out from the game as it is (./inbox). Each row's
 *   one button does the thing, through the game's own action (the mail's `openPending`, the wake's
 *   `useWake`, the ascend sheet), and closes the mailbox.
 * - **Notes:** news about the player's things, kept by the reminders (lib/inbox/notes), newest
 *   first, each new one marked while the mailbox is open. A note that names a place in the game
 *   opens it. Notes that couldn't be read say so, never "no notes".
 */
import { useEffect, useState, type ReactNode } from "react";
import { useGame } from "../state";
import { Button } from "../primitives";
import { MomentIcon } from "../MomentIcon";
import type { GameIconName } from "@/lib/gameIcons";
import { LOGO, LOGO_A, logoA } from "@/lib/cardArt/logo";
import { svgDataUri } from "@/lib/cardArt/engrave";
import { goTarget } from "@/lib/gameLinks";
import type { NoteKind, NoteView } from "@/lib/inbox/notes";
import { faceListText, sceneMeta, type FaceMilestone } from "@/lib/scenes";
import { SceneThumb } from "../../scenes/SceneFrame";
import { MailThumb } from "../mail/MailThumb";
import { EngravedMark } from "../EngravedMark";
import { useWake } from "../wake/wakeRun";
import { wordsToFeed, feedAllLabel } from "../feedAll";
import { useWakeCost } from "../useWakeCost";
import { usePrefersReducedMotion } from "../motionPrefs";
import { ago, todoText, type Todo } from "./inbox";
import type { Inbox } from "./useInbox";

/** `fresh`: the notes that were new when the mailbox opened (they stay marked while it is open). */
export function InboxList({
  inbox,
  fresh,
  freshMilestones = EMPTY_SET,
  onDone,
}: {
  inbox: Inbox;
  fresh: ReadonlySet<number>;
  freshMilestones?: ReadonlySet<number>;
  onDone: () => void;
}) {
  const g = useGame();
  const { todos, notes, milestones = [], triedMilestones = EMPTY_SET, markMilestoneTried } = inbox;
  const noteList = Array.isArray(notes) ? notes : [];
  const newestNote = useNewest(Array.isArray(notes) ? notes.map((n) => n.id) : null);
  const newestTodo = useNewest(todos ? todos.map((t) => t.key) : null);
  const newMilestones = milestones.filter((m) => freshMilestones.has(m.words));
  const seenMilestones = milestones.filter((m) => !freshMilestones.has(m.words));
  const hasNotes = noteList.length > 0 || milestones.length > 0 || notes === "failed";
  if (!todos) return <p className="py-4 text-sm text-ink/70">Checking what waits for you…</p>;
  if (todos.length === 0 && !hasNotes)
    return (
      <div className="py-4">
        <p className="text-sm font-medium">{notes === null ? "Checking your notes…" : "Nothing is waiting for you."}</p>
        <p className="text-xs text-ink/70">Mail to open, words to wake, and news about your words come here.</p>
      </div>
    );
  const openMilestone = (m: FaceMilestone) => {
    markMilestoneTried?.(m.words);
    onDone();
    g.openSheet({ kind: "faceMilestone", words: m.words });
  };
  return (
    <div className="flex flex-col gap-4">
      {todos.length > 0 && (
        <section aria-label="To do">
          <h3 className="mb-2 text-sm font-medium text-ink/70">To do</h3>
          <ul className="flex flex-col gap-3">
            {todos.map((t) => (
              <li key={t.key}>
                <TodoRow todo={t} arriving={newestTodo === t.key} onDone={onDone} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {hasNotes && (
        <section aria-label="Notes" className={todos.length > 0 ? "border-t-2 border-ink/15 pt-3" : ""}>
          <h3 className="mb-2 text-sm font-medium text-ink/70">Notes</h3>
          {notes === "failed" && milestones.length === 0 ? (
            <p className="text-sm text-ink/70">
              Your notes couldn’t be read just now.{" "}
              <button onClick={inbox.reloadNotes} className="font-medium text-ink underline">
                Try again
              </button>
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {newMilestones.map((m) => (
                <li key={`milestone-${m.words}`}>
                  <MilestoneRow milestone={m} fresh tried={triedMilestones.has(m.words)} onOpen={() => openMilestone(m)} />
                </li>
              ))}
              {notes === "failed" && (
                <li>
                  <p className="text-sm text-ink/70">
                    Other notes couldn’t be read just now.{" "}
                    <button onClick={inbox.reloadNotes} className="font-medium text-ink underline">
                      Try again
                    </button>
                  </p>
                </li>
              )}
              {noteList.map((n) => (
                <li key={n.id}>
                  {n.kind === "gift" && n.face ? (
                    <GiftRow
                      note={n}
                      fresh={fresh.has(n.id)}
                      opened={inbox.opened.has(n.id)}
                      onOpen={() => {
                        const face = n.face!;
                        inbox.markOpened(n.id);
                        onDone();
                        g.openSheet({
                          kind: "shopBought",
                          id: 0,
                          name: sceneMeta(face).name,
                          scene: face,
                          isCase: false,
                          note: { title: n.title, body: n.body },
                        });
                      }}
                    />
                  ) : (
                    <NoteRow note={n} fresh={fresh.has(n.id)} arriving={newestNote === n.id} onDone={onDone} />
                  )}
                </li>
              ))}
              {seenMilestones.map((m) => (
                <li key={`milestone-${m.words}`}>
                  <MilestoneRow milestone={m} fresh={false} tried={triedMilestones.has(m.words)} onOpen={() => openMilestone(m)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

const EMPTY_SET: ReadonlySet<number> = new Set();

/**
 * The game's own mark (logo A: its tile, with the letters' eyes, without the paper square), for a
 * note FROM the game: the owner's own notes ("news", decisions.md #77, part 4). A still picture.
 */
// The box takes in the eyes, which stand above the tile, and the tile's shadow at its bottom right.
const GAME_MARK = svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_A.ring.x - 10} ${LOGO_A.ring.y - 24} ${LOGO_A.ring.s + 28} ${LOGO_A.ring.s + 28}">${logoA().replace(`<rect width="${LOGO}" height="${LOGO}" fill="${LOGO_A.paper}"/>`, "")}</svg>`);
// eslint-disable-next-line @next/next/no-img-element -- a still picture made here, not a file to optimise
const gameMark = <img src={GAME_MARK} alt="" width={26} height={26} draggable={false} />;

/**
 * Each kind of note's picture. Every kind is named (a new kind fails the typecheck here, never
 * falls back to another kind's picture): coins only for $WORD (a sale, a payday), and the game's
 * mark for a note from the game.
 */
const NOTE_ICON: Record<NoteKind, GameIconName | null> = {
  sold: "coins",
  payday: "coins",
  bounty: "bounty",
  deal: "market",
  // never kept as a note: it names a word on the player's private wishlist (lib/inbox/notes)
  wish: "wishOn",
  jackpot: "pot",
  sets: "dictionary",
  letterpress: "letterpress",
  // never kept as a note: it comes every day, and the Jackpot page says the same
  reveal: "pot",
  news: null, // the game's mark
  gift: "gift",
  // never kept as notes (the To do says them as they are), but named, so none is ever a guess
  hunger: "wake",
  daily: "pack",
};

/** A note's picture. `arriving`: it landed while the inbox was open, so its icon plays once. */
function noteIcon(kind: NoteKind, arriving = false): ReactNode {
  const name = NOTE_ICON[kind];
  return name ? <MomentIcon name={name} size={20} place="badge" arriving={arriving} /> : gameMark;
}

/**
 * What arrived while the list was open: the newest entry, when it is one the list had not shown
 * (decisions.md #123, a badge plays for the newest note only). The list's first load is not news.
 */
function useNewest<K>(keys: readonly K[] | null): K | undefined {
  const [shown, setShown] = useState<ReadonlySet<K> | null>(null);
  const joined = keys ? JSON.stringify(keys) : null;
  useEffect(() => {
    if (keys) setShown((had) => new Set([...(had ?? []), ...keys]));
    // keys is read through `joined`, its identity changes on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined]);
  const top = keys?.[0];
  return shown && top !== undefined && !shown.has(top) ? top : undefined;
}

/**
 * A note's first line: its title, and when it came at the right, in the card's serif (a fact), so
 * the time reads apart from the note's words (the owner: the time under the words was "too close
 * to the message text and looks not quite right").
 */
function NoteHead({ title, at, fresh }: { title: string; at: string; fresh: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <div className="min-w-0 text-sm font-medium leading-snug">
        {fresh && <span className="mb-[2px] mr-1.5 inline-block h-2 w-2 rounded-full bg-ink align-middle" aria-label="New" />}
        {title}
      </div>
      <time dateTime={at} className="fact shrink-0 whitespace-nowrap text-xs text-ink/70">
        {ago(at, Date.now())}
      </time>
    </div>
  );
}

/** A card-face unlock milestone (3, 5, or 10 words spelled): mini 3-card fan + one-tap Try-On. */
function MilestoneRow({ milestone: m, fresh, tried, onOpen }: { milestone: FaceMilestone; fresh: boolean; tried: boolean; onOpen: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex w-[60px] shrink-0 justify-center">
        <FaceFan faces={m.faces} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0 text-sm font-medium leading-snug">
            {fresh && <span className="mb-[2px] mr-1.5 inline-block h-2 w-2 rounded-full bg-ink align-middle" aria-label="New" />}
            {m.faces.length} new card faces unlocked
          </div>
          <span className="fact shrink-0 whitespace-nowrap text-xs text-ink/70">{m.words} words</span>
        </div>
        <div className="text-xs leading-snug text-ink/70">{faceListText(m.faces)} are yours for good. Try them on any card.</div>
      </div>
      <div className="shrink-0">
        <Button size="sm" variant="ghost" onClick={onOpen}>
          {tried ? "See them" : "Try them"}
        </Button>
      </div>
    </div>
  );
}

/** Three miniature face cards fanned neatly for the mailbox milestone icon. */
function FaceFan({ faces }: { faces: readonly FaceMilestone["faces"][number][] }) {
  const layout = [
    "left-0 top-2 -rotate-[9deg] z-[1]",
    "left-[9px] top-1 z-[2]",
    "left-[18px] top-2 rotate-[9deg] z-[3]",
  ];
  return (
    <div className="relative h-9 w-[52px]" aria-hidden>
      {faces.slice(0, 3).map((id, i) => (
        <span
          key={id}
          className={`card-corner absolute block w-[34px] overflow-hidden border-[1.5px] border-ink bg-card ${layout[i] ?? ""}`}
        >
          <SceneThumb scene={id} />
        </span>
      ))}
    </div>
  );
}

/** A gift: sealed until it is opened (the face was theirs already: opening is the ceremony). */
function GiftRow({ note: n, fresh, opened, onOpen }: { note: NoteView; fresh: boolean; opened: boolean; onOpen: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex w-[60px] shrink-0 justify-center">
        <MailThumb width={60} count={0} />
      </div>
      <div className="min-w-0 flex-1">
        <NoteHead title={n.title} at={n.at} fresh={fresh && !opened} />
        <div className="text-xs leading-snug text-ink/70">{n.body}</div>
      </div>
      <div className="shrink-0">
        <Button size="sm" variant="ghost" onClick={onOpen}>
          {opened ? "See it" : "Open"}
        </Button>
      </div>
    </div>
  );
}

function NoteRow({ note: n, fresh, arriving, onDone }: { note: NoteView; fresh: boolean; arriving: boolean; onDone: () => void }) {
  const g = useGame();
  const to = goTarget(n.go);
  const body = (
    <>
      <div className="flex w-[60px] shrink-0 justify-center">
        <Round>{noteIcon(n.kind, arriving)}</Round>
      </div>
      <div className="min-w-0 flex-1 text-left">
        <NoteHead title={n.title} at={n.at} fresh={fresh} />
        <div className="text-xs leading-snug text-ink/70">{n.body}</div>
      </div>
    </>
  );
  if (!to) return <div className="flex items-start gap-3">{body}</div>;
  return (
    <button
      onClick={() => {
        onDone();
        g.nav(to.view, to.section);
      }}
      className="flex w-full items-start gap-3 rounded-xl text-left"
    >
      {body}
    </button>
  );
}

function TodoRow({ todo: t, arriving, onDone }: { todo: Todo; arriving: boolean; onDone: () => void }) {
  const g = useGame();
  const wake = useWake();
  const reduced = usePrefersReducedMotion();
  const toWake = t.kind === "wake" ? wordsToFeed(g.state.words) : [];
  const wakeCost = useWakeCost(toWake);
  const { title, sub } = todoText(t);
  const act = (fn: () => void) => () => {
    onDone();
    fn();
  };
  let pic: ReactNode;
  let action: ReactNode;
  switch (t.kind) {
    case "mail":
      pic = <MailThumb width={60} count={g.nextMail ?? 5} />;
      action = (
        <Button size="sm" variant="ghost" onClick={act(g.openPending)}>
          Open
        </Button>
      );
      break;
    case "daily":
      pic = <MailThumb width={60} count={1} />;
      action = (
        <Button
          size="sm"
          variant="primary"
          onClick={act(() => {
            // "pending" = the onchain flow started; only a real null means "already pulled" (TodayLetters)
            if (g.dailyMint() === null) g.toast("Already claimed today", "info");
          })}
        >
          Pull
        </Button>
      );
      break;
    case "wake": {
      pic = (
        <Round>
          <MomentIcon name="wake" size={22} place="badge" arriving={arriving} />
        </Round>
      );
      action = toWake.length ? (
        <Button size="sm" variant="teal" onClick={act(() => wake(toWake, { all: toWake.length > 1, focus: toWake[0].word, reduced }))}>
          {feedAllLabel(toWake)}
        </Button>
      ) : null;
      break;
    }
    case "ascend":
      pic = <Round><EngravedMark kind="star" size={20} /></Round>;
      action = (
        <Button size="sm" variant="ghost" onClick={act(() => g.openSheet({ kind: "ascend", word: t.words[0] }))}>
          Finish
        </Button>
      );
      break;
    case "collect":
      pic = (
        <Round>
          <MomentIcon name="coins" size={20} place="badge" arriving={arriving} />
        </Round>
      );
      action = (
        <Button size="sm" variant="ghost" onClick={act(() => g.openSheet({ kind: "earnings" }))}>
          Open
        </Button>
      );
      break;
  }
  return (
    <div className="flex items-center gap-3">
      <div className="flex w-[60px] shrink-0 justify-center">{pic}</div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium leading-snug">{title}</div>
        <div className="text-xs leading-snug text-ink/70">{sub}</div>
        {t.kind === "wake" && toWake.length > 0 && wakeCost.ready && wakeCost.cost.text && (
          <div className={`mt-0.5 text-xs tabular-nums ${wakeCost.cost.isFree ? "font-medium text-teal-ink" : "text-ink/70"}`}>
            {wakeCost.cost.text}
          </div>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

const Round = ({ children }: { children: ReactNode }) => <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink bg-card">{children}</span>;
