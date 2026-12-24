"use client";
/**
 * Client wrapper for the standalone public Collector page (`/c/[address]`).
 * Reuses `CollectorView` in read-only public mode and navigates to `/s/[word]` when a visitor
 * taps any Showcase Word Card.
 */
import { useRouter } from "next/navigation";
import { CollectorView } from "@/components/game/CollectorView";
import type { PlayerCollectorResponse } from "@/lib/wordmarks";

export function PublicCollectorClient({ data }: { data: PlayerCollectorResponse }) {
  const router = useRouter();
  return (
    <CollectorView
      mode="public"
      data={data}
      onOpenWord={(word) => router.push(`/s/${encodeURIComponent(word)}`)}
    />
  );
}
