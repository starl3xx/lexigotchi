"use client";
/**
 * Pauses CSS and SVG SMIL animations inside below-the-fold landing sections whenever they are
 * scrolled offscreen or the tab is hidden. Zero visual change when in view; cuts active offscreen
 * animations on `/` from 270+ down to just the visible viewport.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

export function PauseOffscreen({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
      },
      { rootMargin: "120px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  const paused = !inView || hidden;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    for (const svg of el.querySelectorAll<SVGSVGElement>("svg")) {
      if (!svg.querySelector("animateTransform, animate")) continue;
      if (paused) {
        if (typeof svg.pauseAnimations === "function") svg.pauseAnimations();
      } else if (!svg.closest(".scene-offscreen")) {
        if (typeof svg.unpauseAnimations === "function") svg.unpauseAnimations();
      }
    }
  }, [paused]);

  const cls = [className, paused ? "scene-offscreen" : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div ref={ref} className={cls}>
      {children}
    </div>
  );
}
