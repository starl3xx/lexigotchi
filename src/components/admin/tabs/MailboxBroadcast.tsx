"use client";
/**
 * Send to every mailbox, from the Broadcast tab (decisions.md #77, part 4; `/api/admin/inbox`, gated
 * on the server like Players). A note to everyone, or a note and a card face to every ACTIVE player
 * (a profile that connected in the last 30 days), or to everyone who has EVER connected (the New
 * Year face), one a profile, the face theirs from that moment.
 *
 * Every send asks for a typed word first: it reaches every mailbox at once. Each send has its own
 * id, so a second press (or a retry) adds nothing. A send can be DELETED from the list under it (a
 * typo, a mistake), also typed-to-confirm: its notes leave every mailbox at the game's next read,
 * and a gift's faces stay given unless "take the face back" is chosen.
 */
import { useMemo, useState } from "react";
import type { MailboxBroadcastState } from "@/app/api/admin/inbox/route";
import { BODY_MAX, TITLE_MAX, type SentMailing } from "@/lib/inbox/gifts";
import { sceneMeta } from "@/lib/scenes";
import { useAdminApi } from "../useAdminApi";
import { GatedState } from "../GatedState";
import { AdminCard, Banner, ConfirmButton, Field, SectionLabel, TextField, type Tone } from "../ui";
import { Info, Warning } from "../icons";
import { when } from "../time";

const newSendId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function MailboxBroadcast() {
  // Who a face goes to: the active players, or everyone who has ever connected.
  const [everyone, setEveryone] = useState(false);
  const api = useAdminApi<MailboxBroadcastState>("/api/admin/inbox");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [face, setFace] = useState<string | null>(null);
  const [sendId, setSendId] = useState(newSendId);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: Tone; text: string } | null>(null);
  const faces = api.data?.faces ?? null;
  const chosen = useMemo(() => faces?.find((f) => f.id === face) ?? null, [faces, face]);

  if (api.refusal) {
    return <GatedState refusal={api.refusal} canSignIn={api.canSignIn} signIn={api.signIn} signingIn={api.signingIn} signInError={api.signInError} address={api.address} />;
  }
  const head = "Mailbox: send to every player";
  if (api.data && !api.data.configured) {
    return (
      <AdminCard title={head}>
        <Banner tone="warning" icon={<Warning weight="bold" size={14} />}>
          <span className="text-xs">There&apos;s no database on this deployment, so there are no mailboxes to send to.</span>
        </Banner>
      </AdminCard>
    );
  }

  const t = title.trim();
  const b = body.trim();
  const ready = !!t && !!b && t.length <= TITLE_MAX && b.length <= BODY_MAX && (!face || chosen?.giftable === true);
  const active = api.data?.active;
  const ever = api.data?.everyone;
  const profilesOf = (n: number) => `${n.toLocaleString("en-US")} profile(s)`;
  const facesTo = everyone ? (ever == null ? "every profile that ever connected" : `all ${profilesOf(ever)} that ever connected`) : active == null ? "every active profile" : `${active.toLocaleString("en-US")} active profile(s)`;
  const send = async () => {
    setBusy(true);
    setSaid(null);
    const res = await api.send<{ ok: true; to: "all" | number; notes: number; faces: number }>("/api/admin/inbox", { sendId, title: t, body: b, face, ...(face && everyone ? { everyone: true } : {}), confirm: "SEND" });
    setBusy(false);
    if (!res.ok) return setSaid({ tone: "error", text: `Not sent: ${res.error}` });
    const r = res;
    setSaid({
      tone: "accent",
      text:
        r.to === "all"
          ? r.notes ? "Sent: every mailbox shows it for 30 days." : "Already sent (this send was kept before)."
          : `Sent to ${r.to.toLocaleString("en-US")} profile(s): ${r.notes} note(s) and ${r.faces} face(s) new.`,
    });
    // the next send is a new one
    setSendId(newSendId());
    setTitle("");
    setBody("");
    setFace(null);
    setEveryone(false);
    api.reload();
  };
  const remove = async (m: SentMailing, takeBack: boolean) => {
    setBusy(true);
    setSaid(null);
    const res = await api.send<{ ok: true; notes: number; faces: number }>("/api/admin/inbox", { action: "delete", noteId: m.noteId, takeBack, confirm: "DELETE" });
    setBusy(false);
    if (!res.ok) return setSaid({ tone: "error", text: `Not deleted: ${res.error}` });
    setSaid({
      tone: "accent",
      text: `Deleted “${m.title}”: it leaves every mailbox at the game’s next read (within five minutes).${takeBack ? ` ${res.faces} face(s) taken back.` : m.kind === "gift" ? " Everyone keeps the face." : ""}`,
    });
    api.reload();
  };

  return (
    <AdminCard title={head}>
      <Banner tone="ok" icon={<Info weight="bold" size={14} />}>
        <span className="text-xs">
          A note only goes to everyone: every player sees it in their mail for 30 days. With a card face it goes to the{" "}
          {active == null ? "active players" : `${active.toLocaleString("en-US")} active profile(s)`} (connected in the last 30 days, counted from the
          unsigned wallet sightings), or to everyone who has ever connected, one a profile, and the face is theirs at once. Anything sent can be deleted below: it leaves every mailbox
          within five minutes, and a given face can be taken back too.
        </span>
      </Banner>

      <div className="mt-4 space-y-3">
        <Field label="Title" hint={`${t.length}/${TITLE_MAX}`}>
          <TextField value={title} onChange={(e) => setTitle(e.target.value)} invalid={t.length > TITLE_MAX} placeholder="A new card face, from Lexigotchi" />
        </Field>
        <Field label="What it says" hint={`${b.length}/${BODY_MAX}`}>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder="For everyone who played this month."
            className={`w-full rounded-xl border-[3px] ${b.length > BODY_MAX ? "border-candy" : "border-ink"} bg-paper px-3 py-2 text-sm outline-none focus:bg-paper-dark/40`}
          />
        </Field>

        <div>
          <SectionLabel>attach</SectionLabel>
          <div className="flex flex-col gap-1.5 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="mail-face" checked={face === null} onChange={() => setFace(null)} /> Nothing: a note to everyone
            </label>
            {faces === null ? (
              <span className="text-xs text-ink/50">
                {api.loading ? "Reading which faces can be given…" : <>The Shop&apos;s list couldn&apos;t be read, so no face can be given right now.</>}
              </span>
            ) : (
              faces.map((f) => (
                <label key={f.id} className={`flex items-center gap-2 ${f.giftable ? "" : "text-ink/45"}`}>
                  <input type="radio" name="mail-face" disabled={!f.giftable} checked={face === f.id} onChange={() => setFace(f.id)} /> A card face: {f.name}
                  {f.why && <span className="text-xs">({f.why})</span>}
                </label>
              ))
            )}
          </div>
        </div>

        {face && (
          <div>
            <SectionLabel>who gets it</SectionLabel>
            <div className="flex flex-col gap-1.5 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" name="mail-who" checked={!everyone} onChange={() => setEveryone(false)} /> Active players{active == null ? "" : `: ${profilesOf(active)}`} (connected in the last 30 days)
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="mail-who" checked={everyone} onChange={() => setEveryone(true)} /> Everyone who has ever connected{ever == null ? "" : `: ${profilesOf(ever)}`}
              </label>
              {api.data && (everyone ? ever : active) == null && <span className="text-xs text-ink/60">The count couldn’t be read.</span>}
            </div>
          </div>
        )}

        {(t || b) && (
          <div className="rounded-xl border-2 border-dashed border-ink/25 bg-paper px-3 py-2 text-sm">
            <div className="text-[10px] font-bold text-ink/50">How it shows in the mail{face ? ", sealed until they open it" : ""}</div>
            <div className="font-bold">{t || "…"}</div>
            <div className="text-ink/70">{b || "…"}</div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <ConfirmButton phrase="send" disabled={busy || !ready} onConfirm={() => void send()}>
            {face ? `Send it and the face to ${facesTo}` : "Send the note to everyone"}
          </ConfirmButton>
        </div>
        {said && (
          <Banner tone={said.tone} icon={<Info weight="bold" size={14} />}>
            <span className="text-xs">{said.text}</span>
          </Banner>
        )}
      </div>

      <div className="mt-6 space-y-2">
        <SectionLabel>sent</SectionLabel>
        {api.data?.sent == null ? (
          <span className="text-xs text-ink/50">{api.data ? "What was sent couldn’t be read." : "Loading…"}</span>
        ) : api.data.sent.length === 0 ? (
          <span className="text-xs text-ink/50">Nothing sent yet.</span>
        ) : (
          <ul className="space-y-3">
            {api.data.sent.map((m) => (
              <li key={m.noteId} className="rounded-xl border-2 border-ink/15 bg-paper px-3 py-2">
                <div className="text-sm font-bold">{m.title}</div>
                <div className="text-sm text-ink/70">{m.body}</div>
                <div className="mt-1 text-xs text-ink/50">
                  {when(m.at)} ·{" "}
                  {m.to === "all" ? "to everyone" : `to ${m.to.toLocaleString("en-US")} profile(s)`}
                  {m.face ? ` · ${sceneMeta(m.face).name}, ${m.faces.toLocaleString("en-US")} still given` : ""}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <ConfirmButton phrase="delete" disabled={busy} onConfirm={() => void remove(m, false)}>
                    {m.kind === "gift" ? "Delete the note (they keep the face)" : "Delete it from every mailbox"}
                  </ConfirmButton>
                  {m.kind === "gift" && m.faces > 0 && (
                    <ConfirmButton phrase="delete" disabled={busy} onConfirm={() => void remove(m, true)}>
                      Delete it and take the face back
                    </ConfirmButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AdminCard>
  );
}
