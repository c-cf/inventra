"use client";

import { useCallback, useEffect, useRef } from "react";

type Pending = { timer: ReturnType<typeof setTimeout>; run: () => void };

/**
 * Runs the latest scheduled task once `delay` ms pass without a newer one.
 *
 * A task still waiting when the component goes away runs right then instead of being
 * dropped: Next hides a page the user leaves (running this cleanup), and the page
 * should reflect what was typed when they come back.
 */
export function useDebouncer(delay: number) {
  const pending = useRef<Pending | null>(null);

  const cancel = useCallback(() => {
    if (pending.current === null) return;
    clearTimeout(pending.current.timer);
    pending.current = null;
  }, []);

  /** Run `task` after the delay, replacing any task still waiting. */
  const later = useCallback(
    (task: () => void) => {
      cancel();
      const run = () => {
        pending.current = null;
        task();
      };
      pending.current = { timer: setTimeout(run, delay), run };
    },
    [cancel, delay],
  );

  /** Run `task` now, dropping any task still waiting. */
  const now = useCallback(
    (task: () => void) => {
      cancel();
      task();
    },
    [cancel],
  );

  useEffect(
    () => () => {
      const waiting = pending.current;
      if (waiting === null) return;
      clearTimeout(waiting.timer);
      waiting.run();
    },
    [],
  );

  return { later, now };
}
