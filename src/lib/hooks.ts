"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { SEED_IDS } from "./seed";
import { generateHistory } from "./seed/history";
import { useStore } from "./store";
import type { Submission } from "./types";

const tickers = new Map<number, (cb: () => void) => () => void>();
function ticker(ms: number) {
  let sub = tickers.get(ms);
  if (!sub) {
    sub = (cb) => {
      const t = setInterval(cb, ms);
      return () => clearInterval(t);
    };
    tickers.set(ms, sub);
  }
  return sub;
}

/**
 * Current time, refreshed every `intervalMs`. The server snapshot is the epoch: during the static
 * prerender only the sidebar renders (pages wait for the store to rehydrate) and its counts are all zero.
 */
export function useNow(intervalMs = 30_000) {
  const t = useSyncExternalStore(
    ticker(intervalMs),
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => 0,
  );
  return useMemo(() => new Date(t), [t]);
}

/** Illustrative history, anchored to the moment the demo was seeded so it lines up with the live queue. */
export function useHistory(): Submission[] {
  const anchor = useStore((s) => s.anchor);
  return useMemo(() => (anchor ? generateHistory(new Date(anchor), SEED_IDS) : []), [anchor]);
}

export function useAllSubmissions(): Submission[] {
  const live = useStore((s) => s.submissions);
  const hist = useHistory();
  return useMemo(() => [...live, ...hist], [live, hist]);
}

export function useSubmission(id: string) {
  return useStore((s) => s.submissions.find((x) => x.id === id));
}

/** Pages render after the store rehydrates, so the browser's own jump to #anchor has already missed. Redo it. */
export function useHashScroll() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  }, []);
}
