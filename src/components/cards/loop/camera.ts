/**
 * The share video's camera (./loopRenderer), kept apart from the renderer so the share panel can
 * work out where the card stands without loading the video's drawing code (OGL loads on the tap).
 */
import { CARD_H, CARD_W } from "@/lib/cardArt/engrave";

/** The camera's field of view, top to bottom, in degrees, and how far it stands from the card (in card heights). */
export const LOOP_CAMERA = { fov: 30, distance: 2.65 } as const;

/** How many pixels one unit of the scene (the card's height) is at rest, in a frame `height` pixels tall. 507 in the 720-tall video. */
export function unitPixels(height: number): number {
  return height / (2 * LOOP_CAMERA.distance * Math.tan((LOOP_CAMERA.fov * Math.PI) / 360));
}

/** The card's width in pixels at rest (flat, not lifted), in a frame `height` pixels tall. 901 in the 720-tall video. */
export function restingCardWidth(height: number): number {
  const cardHeight = unitPixels(height);
  return (cardHeight * CARD_W) / CARD_H;
}
