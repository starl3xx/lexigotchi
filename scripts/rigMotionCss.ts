/**
 * The letter rig's loops as plain CSS, read from tailwind.config.ts: every `tc-*` animation and its
 * keyframes, for a picture that runs outside the app (the docs' SVGs, the Telegram stickers). In the
 * app Tailwind writes the same rules; here they are written once, from the same numbers.
 */
import tailwind from "../tailwind.config";

type Frames = Record<string, Record<string, string>>;
const theme = (tailwind as { theme: { extend: { keyframes: Record<string, Frames>; animation: Record<string, string> } } }).theme.extend;
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** `@keyframes tcX{…}.animate-tc-x{animation:…}` for each of the rig's loops, one a line. */
export const RIG_MOTION_CSS = Object.entries(theme.animation)
  .filter(([name]) => name.startsWith("tc-"))
  .map(([name, value]) => {
    const frames = theme.keyframes[value.split(" ")[0]];
    const body = Object.entries(frames)
      .map(([at, decl]) => `${at}{${Object.entries(decl).map(([k, v]) => `${kebab(k)}:${v}`).join(";")}}`)
      .join("");
    return `@keyframes ${value.split(" ")[0]}{${body}}.animate-${name}{animation:${value}}`;
  })
  .join("\n");
