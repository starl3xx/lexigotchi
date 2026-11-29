"use client";
/**
 * What is in the mailbox (decisions.md #77): the same list in the panel that drops from the bar on
 * a computer and in the sheet on a phone. One group for now, To do: what waits for the player, worked
 * out from the game as it is (./inbox). Each row's one button does the thing, through the game's own
 * action (the mail's `openPending`, the wake's `useWake`, the ascend sheet), and closes the mailbox.
 */
import type { ReactNode } from "react";
import { useGame } from "../state";
import { Button } from "../primitives";
import { Alarm, Coins } from "../ui/icons";
import { MailThumb } from "../mail/MailThumb";
import { EngravedMark } from "../EngravedMark";
import { useWake } from "../wake/wakeRun";
import { wordsToFeed, feedAllLabel } from "../feedAll";
import { usePrefersReducedMotion } from "../motionPrefs";
import { todoText, type Todo } from "./inbox";

export function InboxList({ todos, onDone }: { todos: Todo[] | null; onDone: () => void }) {
  if (!todos) return <p className="py-4 text-sm text-ink/70">Checking what waits for you…</p>;
  if (todos.length === 0)
    return (
      <div className="py-4">
        <p className="text-sm font-medium">Nothing is waiting for you.</p>
        <p className="text-xs text-ink/70">Mail to open and words to wake come here.</p>
      </div>
    );
  return (
    <section aria-label="To do">
      <h3 className="mb-2 text-sm font-medium text-ink/70">To do</h3>
      <ul className="flex flex-col gap-3">
        {todos.map((t) => (
          <li key={t.key}>
            <TodoRow todo={t} onDone={onDone} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TodoRow({ todo: t, onDone }: { todo: Todo; onDone: () => void }) {
  const g = useGame();
  const wake = useWake();
  const reduced = usePrefersReducedMotion();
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
      // the words "Wake all" wakes, read again at the tap, so the button and the send agree
      const toWake = wordsToFeed(g.state.words);
      pic = <Round><Alarm weight="fill" size={20} /></Round>;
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
      pic = <Round><Coins weight="fill" size={20} /></Round>;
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
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

const Round = ({ children }: { children: ReactNode }) => <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink bg-card">{children}</span>;
