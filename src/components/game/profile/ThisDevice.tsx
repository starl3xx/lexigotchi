"use client";
/**
 * What this browser keeps (decisions.md #68): sound (decisions.md #49, part 4) and the player's
 * picture on their cards (decisions.md #48). Neither is stored with the profile, so the part says
 * it once for both. Sound is here as well as in More because the desktop rail has no More, and the
 * small switch under an envelope is there only while mail is open.
 */
import { useViewer } from "../useViewer";
import { resolveIdentity, useProfile } from "../useProfile";
import { useSound } from "../useSound";
import { Switch } from "../controls";
import { SpeakerHigh, SpeakerSlash } from "../ui/icons";
import { CardStampChoice } from "../../cards/CardStamp";
import { Row, Section } from "./parts";

export function ThisDevice() {
  const sound = useSound();
  const viewer = useViewer();
  const p = useProfile();
  const me = resolveIdentity(viewer, p.profile);
  // Only where there is something to choose: a build with sounds, a picture to stamp.
  if (!sound.ready && !me.pfpUrl) return null;
  return (
    <Section id="device" title="This device" sub="Kept in this browser only.">
      <div className="divide-y-2 divide-ink/10">
        {sound.ready && (
          <Row
            icon={sound.on ? <SpeakerHigh weight="fill" size={14} className="text-teal-ink" /> : <SpeakerSlash weight="bold" size={14} className="text-ink/40" />}
            name="Sound"
            detail="Your mail makes a little noise: paper, a stamp, a tile for each letter, and a bell for a rare one."
            // Its change event comes from the tap itself, which is what turning sound on needs.
            action={<Switch aria-label="Sound" checked={sound.on} onChange={(e) => sound.set(e.target.checked)} />}
          />
        )}
        {me.pfpUrl && <CardStampChoice />}
      </div>
    </Section>
  );
}
