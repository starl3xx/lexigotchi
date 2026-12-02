import { redirect } from "next/navigation";
import { PITCH_SLUGS } from "@/components/landing/collabPitches";

/**
 * `/collab` was the one pitch page. Each company has its own now (`/collab/{slug}`,
 * ./[partner]/page.tsx), so this address goes to the first of them: a link sent before the move
 * still opens the page it opened. A passing redirect, never a kept one: what this address shows is
 * the owner's to decide again when there is more than one company.
 */
export default function Collab() {
  redirect(`/collab/${PITCH_SLUGS[0]}`);
}
