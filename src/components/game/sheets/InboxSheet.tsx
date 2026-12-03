"use client";
/**
 * The mailbox on a phone (decisions.md #77, P-A): the game's own sheet, from the bottom. On a
 * computer it is the panel that drops from the bar (inbox/InboxPanel); the list is the same.
 */
import { useEffect, useState } from "react";
import { Sheet } from "../primitives";
import { useGame } from "../state";
import { InboxList } from "../inbox/InboxList";
import { useInbox } from "../inbox/useInbox";

export function InboxSheet() {
  const { closeSheet } = useGame();
  const inbox = useInbox();
  const { markSeen } = inbox;
  // The notes that were new when it opened, and any that arrive while it is open, stay marked while
  // it is open (seeing them marks them seen at once; Bugbot on #373). Before markSeen's effect.
  const [fresh, setFresh] = useState<ReadonlySet<number>>(() => inbox.unread);
  const [freshMilestones, setFreshMilestones] = useState<ReadonlySet<number>>(() => inbox.unreadMilestones);
  const { unread, unreadMilestones } = inbox;
  useEffect(() => {
    if ([...unread].some((id) => !fresh.has(id))) setFresh(new Set([...fresh, ...unread]));
  }, [unread, fresh]);
  useEffect(() => {
    if ([...unreadMilestones].some((w) => !freshMilestones.has(w))) {
      setFreshMilestones(new Set([...freshMilestones, ...unreadMilestones]));
    }
  }, [unreadMilestones, freshMilestones]);
  // what the player can see is seen: on opening, and as anything arrives while it is open
  useEffect(() => markSeen(), [markSeen]);
  return (
    <Sheet open onClose={closeSheet} title="Your mail">
      <InboxList inbox={inbox} fresh={fresh} freshMilestones={freshMilestones} onDone={closeSheet} />
    </Sheet>
  );
}
