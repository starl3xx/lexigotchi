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
  // the notes that were new when it opened stay marked while it is open (opening marks them seen)
  const [fresh] = useState(() => inbox.unread);
  // what the player can see is seen: on opening, and as anything arrives while it is open
  useEffect(() => markSeen(), [markSeen]);
  return (
    <Sheet open onClose={closeSheet} title="Your mail">
      <InboxList inbox={inbox} fresh={fresh} onDone={closeSheet} />
    </Sheet>
  );
}
