/**
 * A picture's caption goes to Telegram in a form (lib/telegram `sendPhoto`), and a form sends every
 * line break in a text field as two characters, "\r\n" (the HTML form encoding, which Node's
 * `FormData` follows). Telegram counts the caption's entities on the words as they arrive, so an
 * entity after a line break must be counted on them too: the Mythic post's link sat on "e KUD" of
 * "made KUDZU" (2026-12-03), two characters early for the heading's two line breaks.
 *
 * These read what the form really sends (`new Response(form).text()`), never the form's own fields,
 * which are the words before encoding.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { MYTHICS } from "@/lib/ranking";
import { NO_COLLAB } from "@/lib/rarity";
import { sendPhoto } from "@/lib/telegram";
import { alertPost } from "@/lib/telegramAlerts";

const MYTHIC = MYTHICS[0];

/** The caption and its entities as the form carries them to Telegram. */
async function sentForm(body: FormData): Promise<{ caption: string; entities: { type: string; offset: number; length: number }[] }> {
  const res = new Response(body);
  // split on the form's own boundary: the heading's rule of hyphens would end a looser match
  const boundary = `--${res.headers.get("content-type")!.split("boundary=")[1]}`;
  const parts = (await res.text()).split(boundary);
  const field = (name: string) => {
    const part = parts.find((p) => p.startsWith(`\r\nContent-Disposition: form-data; name="${name}"\r\n`));
    return part?.slice(part.indexOf("\r\n\r\n") + 4, -2); // the value, without the line break before the next boundary
  };
  return { caption: field("caption") ?? "", entities: JSON.parse(field("caption_entities") ?? "[]") };
}

/** Each entity's type and the words it covers, as Telegram reads them. */
const covered = (sent: { caption: string; entities: { type: string; offset: number; length: number }[] }) =>
  sent.entities.map((e) => [e.type, sent.caption.slice(e.offset, e.offset + e.length)]);

describe("a picture's caption keeps its formatting where the words are", () => {
  const forms: FormData[] = [];
  afterEach(() => {
    vi.unstubAllGlobals();
    forms.length = 0;
  });
  const telegram = () =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        forms.push(init.body as FormData);
        return new Response(JSON.stringify({ ok: true, result: {} }));
      }),
    );

  it("puts the Mythic post's icon, bold, tag, and link on their own words, after the heading's line breaks", async () => {
    telegram();
    const post = alertPost({ word: MYTHIC, upper: Array.from(MYTHIC, () => false) }, { text: "Ann", mention: 7 }, NO_COLLAB, null);
    await sendPhoto(1, new Blob(["png"]), post.text, { bold: post.bold, mentions: post.mentions, links: post.links, sign: true }, "T");
    expect(covered(await sentForm(forms[0]))).toEqual([
      ["custom_emoji", "💎"],
      ["bold", "Mythic word"],
      ["text_mention", "Ann"],
      ["text_link", MYTHIC],
    ]);
  });

  it("counts a line break the caption already sends as two characters once", async () => {
    telegram();
    const caption = "one\r\ntwo\nthree\rfour WORD";
    const at = caption.indexOf("WORD");
    await sendPhoto(1, new Blob(["png"]), caption, { bold: [{ offset: at, length: 4 }, { offset: caption.indexOf("two"), length: 3 }] }, "T");
    expect(covered(await sentForm(forms[0]))).toEqual([
      ["bold", "WORD"],
      ["bold", "two"],
    ]);
  });
});
