"use client";
/**
 * The clock on the closed game's pages: the time left until lib/opening's hour. It is empty until the
 * page is running (the server's clock would not match the reader's). At zero it never counts on or
 * says the game is open: only the next build opens it, so it asks for a refresh.
 */
import { useEffect, useState } from "react";
import { formatCountdown } from "@/lib/countdown";
import { OPENS_AT_MS, OPENS_LABEL } from "@/lib/opening";

export function OpeningCountdown({ className = "" }: { className?: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(OPENS_AT_MS - Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  const due = left !== null && left <= 0;
  return (
    <div className={`cel inline-block rounded-2xl bg-card px-5 py-3 ${className}`}>
      <p className="text-sm font-medium text-ink/70">{due ? "Opening any minute now" : "Opens on Base in"}</p>
      <p role="timer" className="fig text-3xl leading-tight tabular-nums sm:text-4xl">
        {left === null ? "–" : formatCountdown(left)}
      </p>
      <p className="mt-1 text-xs text-ink/70">{due ? "Refresh this page to play." : OPENS_LABEL}</p>
    </div>
  );
}
