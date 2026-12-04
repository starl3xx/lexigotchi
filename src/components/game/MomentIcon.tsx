"use client";
/**
 * A `GameIcon` that plays its moment when the thing it draws changes (decisions.md #123). Server
 * pages, pictures, and stickers use `GameIcon`, which never moves on its own; a hover-only icon
 * needs only `GameIcon`'s `place` and no JavaScript.
 *
 * - `playOn`: any device. The light changes, a note lands, a word is cased.
 * - `touchPlayOn`: only where there is no hover (a phone's tab opening, a phone's pot growing);
 *   with a mouse the hover has played it already.
 * The first known value of either never plays (`lib/useIconMoment`).
 */
import { useRef, type ComponentProps } from "react";
import type { IconPlace } from "@/lib/iconMotion";
import { useIconMoment } from "@/lib/useIconMoment";
import { GameIcon } from "./GameIcon";

export function MomentIcon({
  playOn,
  touchPlayOn,
  ...icon
}: Omit<ComponentProps<typeof GameIcon>, "ref" | "place"> & {
  place: IconPlace;
  playOn?: unknown;
  touchPlayOn?: unknown;
}) {
  const ref = useRef<SVGSVGElement>(null);
  useIconMoment(ref, playOn);
  useIconMoment(ref, touchPlayOn, { touchOnly: true });
  return <GameIcon {...icon} ref={ref} />;
}
