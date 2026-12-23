"use client";
/**
 * Floating corner X post popup for the landing page (`/`).
 *
 * - Reads `/api/x-feed` (our own cached Typefully published-posts endpoint; the browser never talks
 *   to X or loads a third-party widget).
 * - Waits 1.5 s after posts load, then follows hero & footer visibility via IntersectionObserver:
 *   on wide desktop (>= 1320 px) it shows over the hero and hides at the footer; on narrower
 *   viewports it stays off the hero until you scroll past, and hides at the footer.
 * - On a phone it is one line, the newest post, so it never covers the page (the owner, 2026-12-23:
 *   the full card took the bottom quarter of the screen).
 * - Uses native horizontal scroll snap with 7 s auto-advance, pause on hover/focus, reduced-motion
 *   respect, clickable segment markers, and session-scoped dismissal via sessionStorage.
 * - Zero wallet imports (tests/landing.test.ts).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, X, XLogo } from "@/components/game/ui/icons";
import { X_HANDLE, X_URL } from "@/lib/site";
import { formatXPostDate, tokenizeXPost, type PublishedXPost } from "@/lib/xFeedFormat";

export const X_POPUP_DISMISS_KEY = "lexigotchi:x-popup-dismissed";
const REVEAL_DELAY_MS = 1_500;
const AUTO_ADVANCE_MS = 7_000;
const WIDE_BREAKPOINT_PX = 1_320;
/** Up to here the popup spans the screen (globals.css), and is one line. */
const COMPACT_MAX_PX = 700;
const FOLLOW_URL = `https://x.com/intent/follow?screen_name=${X_HANDLE}`;

function readDismissed(): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(X_POPUP_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function writeDismissed(): void {
  try {
    window.sessionStorage.setItem(X_POPUP_DISMISS_KEY, "1");
  } catch {
    // Private browsing or blocked storage: dismissal still hides the popup for this page view.
  }
}

export function LandingXPopup({
  initialPosts,
  revealDelayMs = REVEAL_DELAY_MS,
}: {
  /** Optional preloaded posts (used by unit tests; production fetches `/api/x-feed`). */
  initialPosts?: readonly PublishedXPost[];
  revealDelayMs?: number;
}) {
  const [posts, setPosts] = useState<readonly PublishedXPost[]>(() => initialPosts ?? []);
  const [dismissed, setDismissed] = useState(false);
  const [ready, setReady] = useState(false);
  const [inHero, setInHero] = useState(false);
  const [inFooter, setInFooter] = useState(false);
  const [wide, setWide] = useState(true);
  const [compact, setCompact] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [failedImages, setFailedImages] = useState<ReadonlySet<string>>(() => new Set());

  const paused = hovered || focused;

  const trackRef = useRef<HTMLDivElement>(null);
  const lastTrackWidthRef = useRef(0);
  const pendingTargetRef = useRef<number | null>(null);
  const suppressScrollRef = useRef(false);
  const settledIndexRef = useRef(0);
  const announceOnSettleRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  // Check session dismissal and fetch published posts on mount (never fetching when dismissed).
  useEffect(() => {
    if (readDismissed()) {
      setDismissed(true);
      return;
    }
    if (initialPosts) return;
    const ctrl = new AbortController();
    fetch("/api/x-feed", { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { posts?: PublishedXPost[] } | null) => {
        if (ctrl.signal.aborted) return;
        const list = Array.isArray(data?.posts) ? data.posts : [];
        if (list.length > 0) setPosts(list);
      })
      .catch(() => {
        // Silent failure: the landing page stays clean without the popup if Typefully is down.
      });
    return () => ctrl.abort();
  }, [initialPosts]);

  // Track prefers-reduced-motion, viewport width, and re-align only when the track's width actually changes.
  useEffect(() => {
    const syncWidth = () => {
      setWide(window.innerWidth >= WIDE_BREAKPOINT_PX);
      setCompact(window.innerWidth <= COMPACT_MAX_PX);
      const track = trackRef.current;
      if (!track || track.clientWidth <= 0) return;
      const prevWidth = lastTrackWidthRef.current;
      lastTrackWidthRef.current = track.clientWidth;
      // Ignore height-only resizes (e.g. mobile URL bar collapse) so in-progress swipes/scrolls stay intact.
      if (prevWidth === 0 || prevWidth === track.clientWidth) return;

      const targetIdx = pendingTargetRef.current ?? settledIndexRef.current;
      const targetLeft = targetIdx * track.clientWidth;
      pendingTargetRef.current = null;
      settledIndexRef.current = targetIdx;
      setActiveIndex(targetIdx);
      if (Math.abs(track.scrollLeft - targetLeft) > 1) {
        suppressScrollRef.current = true;
        if (typeof track.scrollTo === "function") {
          track.scrollTo({ left: targetLeft, behavior: "auto" });
        } else {
          track.scrollLeft = targetLeft;
        }
        window.requestAnimationFrame(() => {
          suppressScrollRef.current = false;
        });
      }
    };
    syncWidth();
    window.addEventListener("resize", syncWidth, { passive: true });

    const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    if (mq) {
      setReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mq.addEventListener?.("change", onChange);
      return () => {
        window.removeEventListener("resize", syncWidth);
        mq.removeEventListener?.("change", onChange);
      };
    }
    return () => window.removeEventListener("resize", syncWidth);
  }, []);

  // Delay initial reveal and attach hero/footer IntersectionObservers once posts exist.
  useEffect(() => {
    if (dismissed || posts.length === 0) return;

    let observer: IntersectionObserver | null = null;
    const timer = window.setTimeout(() => {
      const heroEl = document.querySelector("[data-landing-hero]");
      const footerEl = document.querySelector("footer");
      const vh = window.innerHeight || 0;
      // Measure synchronously before revealing so narrow viewports never flash the popup over the hero.
      if (heroEl && vh > 0) {
        const r = heroEl.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) setInHero(r.bottom > 0 && r.top < vh);
      }
      if (footerEl && vh > 0) {
        const r = footerEl.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) setInFooter(r.bottom > 0 && r.top < vh);
      }
      setReady(true);

      if (typeof IntersectionObserver === "undefined" || (!heroEl && !footerEl)) return;

      // threshold: 0 matches the synchronous overlap check so any hero/footer edge updates immediately.
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.target === heroEl) setInHero(entry.isIntersecting);
            if (entry.target === footerEl) setInFooter(entry.isIntersecting);
          }
        },
        { threshold: 0 },
      );
      if (heroEl) observer.observe(heroEl);
      if (footerEl) observer.observe(footerEl);
    }, revealDelayMs);

    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [dismissed, posts.length, revealDelayMs]);

  const visible = ready && !dismissed && posts.length > 0 && !inFooter && (wide || !inHero);

  const goTo = useCallback(
    (index: number, opts: { userInitiated?: boolean } = {}) => {
      if (posts.length === 0) return;
      const target = ((index % posts.length) + posts.length) % posts.length;
      if (target === settledIndexRef.current && target === activeIndex && pendingTargetRef.current === null) return;
      setActiveIndex(target);
      if (opts.userInitiated) {
        announceOnSettleRef.current = true;
      }
      const track = trackRef.current;
      if (!track || track.clientWidth === 0) {
        settledIndexRef.current = target;
        if (opts.userInitiated) {
          setAnnouncement(`Post ${target + 1} of ${posts.length}`);
          announceOnSettleRef.current = false;
        }
        return;
      }
      const left = target * track.clientWidth;
      // Already at the destination: settle immediately because no scroll/scrollend event will fire.
      if (Math.abs(track.scrollLeft - left) < 1) {
        pendingTargetRef.current = null;
        settledIndexRef.current = target;
        if (opts.userInitiated) {
          setAnnouncement(`Post ${target + 1} of ${posts.length}`);
          announceOnSettleRef.current = false;
        }
        return;
      }
      pendingTargetRef.current = target;
      if (typeof track.scrollTo === "function") {
        track.scrollTo({ left, behavior: reducedMotion ? "auto" : "smooth" });
      } else {
        track.scrollLeft = left;
      }
      if (reducedMotion) {
        pendingTargetRef.current = null;
        settledIndexRef.current = target;
        if (opts.userInitiated) {
          setAnnouncement(`Post ${target + 1} of ${posts.length}`);
          announceOnSettleRef.current = false;
        }
      }
    },
    [posts.length, reducedMotion, activeIndex],
  );

  // The one line is always the newest post, so the full card starts there too when a turned phone
  // brings it back: its track is a new one, at its start (Bugbot on #664).
  useEffect(() => {
    if (!compact) return;
    setActiveIndex(0);
    // The card leaves without saying the pointer or the focus left it, which would pause it for good.
    setHovered(false);
    setFocused(false);
    settledIndexRef.current = 0;
    pendingTargetRef.current = null;
    lastTrackWidthRef.current = 0;
  }, [compact]);

  // Sync active marker with manual horizontal scroll + announce settled changes (Modern Web Guidance).
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if (track.clientWidth > 0) {
      lastTrackWidthRef.current = track.clientWidth;
    }
    if (posts.length <= 1) return;

    const nearestIndex = () => {
      const width = track.clientWidth;
      if (width <= 0) return settledIndexRef.current;
      return Math.max(0, Math.min(posts.length - 1, Math.round(track.scrollLeft / width)));
    };

    const handleSettle = () => {
      // Always trust the track's actual settled position (not a stale pending target if interrupted).
      const idx = nearestIndex();
      pendingTargetRef.current = null;
      const changed = idx !== settledIndexRef.current;
      settledIndexRef.current = idx;
      setActiveIndex(idx);
      if ((changed || announceOnSettleRef.current) && announceOnSettleRef.current) {
        setAnnouncement(`Post ${idx + 1} of ${posts.length}`);
      }
      announceOnSettleRef.current = false;
    };

    const onUserInterrupt = () => {
      if (pendingTargetRef.current !== null) {
        pendingTargetRef.current = null;
      }
    };

    const supportsScrollEnd = "onscrollend" in window;

    const onScroll = () => {
      if (suppressScrollRef.current) return;
      if (pendingTargetRef.current === null) {
        announceOnSettleRef.current = true;
        if (rafRef.current === null) {
          rafRef.current = window.requestAnimationFrame(() => {
            rafRef.current = null;
            const idx = nearestIndex();
            setActiveIndex((prev) => (prev === idx ? prev : idx));
          });
        }
      }
      if (!supportsScrollEnd) {
        if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = window.setTimeout(handleSettle, 140);
      }
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    track.addEventListener("pointerdown", onUserInterrupt, { passive: true });
    track.addEventListener("touchstart", onUserInterrupt, { passive: true });
    track.addEventListener("wheel", onUserInterrupt, { passive: true });
    if (supportsScrollEnd) {
      track.addEventListener("scrollend", handleSettle);
    }

    return () => {
      track.removeEventListener("scroll", onScroll);
      track.removeEventListener("pointerdown", onUserInterrupt);
      track.removeEventListener("touchstart", onUserInterrupt);
      track.removeEventListener("wheel", onUserInterrupt);
      if (supportsScrollEnd) {
        track.removeEventListener("scrollend", handleSettle);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [posts.length, compact]);

  // Auto-advance every 7 seconds while visible, unpaused, and motion is allowed.
  useEffect(() => {
    if (!visible || compact || paused || reducedMotion || posts.length <= 1) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      goTo(activeIndex + 1);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [visible, compact, paused, reducedMotion, posts.length, activeIndex, goTo]);

  const dismiss = useCallback(() => {
    writeDismissed();
    setDismissed(true);
  }, []);

  if (dismissed || posts.length === 0) return null;

  const active = posts[Math.min(activeIndex, posts.length - 1)];
  const postedOn = formatXPostDate(active.publishedAt);

  if (compact) {
    return (
      <aside
        aria-label={`Latest from @${X_HANDLE} on X`}
        data-testid="landing-x-popup"
        className={`x-popup cel flex items-center gap-1 rounded-2xl bg-card py-1 pl-3 pr-1 text-ink${visible ? " is-visible" : ""}`}
      >
        <a href={posts[0].url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-sm">
          <XLogo weight="bold" size={16} aria-hidden className="shrink-0 text-ink/70" />
          <span className="truncate">{posts[0].text.replace(/\s+/g, " ")}</span>
        </a>
        <button type="button" onClick={dismiss} aria-label="Dismiss X updates" className="x-popup-icon-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/70">
          <X weight="bold" size={16} aria-hidden />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-roledescription="carousel"
      aria-label={`Latest from @${X_HANDLE} on X`}
      data-testid="landing-x-popup"
      className={`x-popup cel rounded-2xl bg-card py-4 text-ink${visible ? " is-visible" : ""}`}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
    >
      {/* Header: Avatar + Account + X link & Dismiss */}
      <div className="flex items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-ink bg-[#2a63d2]">
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand seal matching @lexigotchi on X */}
            <img src="/brand/logo-b-192.png" alt="" width={36} height={36} decoding="async" className="h-full w-full object-cover" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate font-display text-sm font-extrabold text-ink">Lexigotchi</p>
            <p className="truncate text-xs text-ink/70">@{X_HANDLE}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <a
            href={X_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open @${X_HANDLE} on X`}
            className="x-popup-icon-btn flex h-8 w-8 items-center justify-center rounded-full text-ink/70 transition-colors hover:text-ink"
          >
            <XLogo weight="bold" size={16} aria-hidden />
          </a>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss X updates"
            className="x-popup-icon-btn flex h-8 w-8 items-center justify-center rounded-full text-ink/70 transition-colors hover:text-ink"
          >
            <X weight="bold" size={16} aria-hidden />
          </button>
        </div>
      </div>

      {/* Scroll-snap post track */}
      <div
        ref={trackRef}
        tabIndex={0}
        role="group"
        aria-label="Recent posts"
        className="x-popup-track mt-3"
      >
        {posts.map((post, i) => {
          const showThumb = Boolean(post.imageUrl && !failedImages.has(post.imageUrl));
          const tokens = tokenizeXPost(post.text);
          return (
            <article
              key={post.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${posts.length}`}
              className="x-popup-slide px-4"
            >
              <div className={showThumb ? "x-popup-grid-media" : ""}>
                <p className="x-popup-text text-sm leading-snug text-ink">
                  {tokens.map((tok, idx) =>
                    tok.accent ? (
                      <span key={idx} className="font-medium text-teal-ink">
                        {tok.text}
                      </span>
                    ) : (
                      <span key={idx}>{tok.text}</span>
                    ),
                  )}
                </p>
                {showThumb && post.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- same-origin cached media proxy
                  <img
                    src={post.imageUrl}
                    alt={post.imageAlt}
                    width={98}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    onError={() => {
                      const broken = post.imageUrl;
                      if (!broken) return;
                      setFailedImages((prev) => {
                        const next = new Set(prev);
                        next.add(broken);
                        return next;
                      });
                    }}
                    className="x-popup-thumb h-16 w-[98px] shrink-0 rounded-[10px] border-2 border-ink/20 bg-paper object-cover"
                  />
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Visually hidden polite live region for user-driven slide changes */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {/* Segmented navigation bar */}
      {posts.length > 1 && (
        <nav aria-label="Choose a post" className="mb-1.5 mt-2 flex items-center gap-1.5 px-4">
          {posts.map((post, i) => {
            const isCurrent = i === activeIndex;
            return (
              <button
                key={post.id}
                type="button"
                aria-label={`Show post ${i + 1} of ${posts.length}`}
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => goTo(i, { userInitiated: true })}
                className="flex h-6 flex-1 cursor-pointer items-center"
              >
                <span className="x-popup-seg" data-active={isCurrent ? "true" : "false"} />
              </button>
            );
          })}
        </nav>
      )}

      {/* Footer: Date + View on X link + Follow CTA */}
      <div className="flex items-center justify-between gap-3 px-4 pt-1">
        <div className="flex min-w-0 items-center gap-2.5 text-xs">
          {postedOn && (
            <time dateTime={active.publishedAt} className="fact text-xs text-ink/70">
              {postedOn}
            </time>
          )}
          <a
            href={active.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-teal-ink hover:underline"
          >
            View on X
            <ArrowRight weight="bold" size={12} aria-hidden />
          </a>
        </div>
        <a
          href={FOLLOW_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="cel-sm press inline-flex shrink-0 items-center rounded-full bg-ink px-3.5 py-1.5 font-display text-xs font-extrabold text-paper"
        >
          Follow on X
        </a>
      </div>
    </aside>
  );
}
