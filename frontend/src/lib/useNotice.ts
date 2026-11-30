"use client";

import { useLayoutEffect, useState } from "react";

/**
 * A short confirmation shown on the page (e.g. "Mouse now has 10 in stock.").
 *
 * Next keeps a page mounted while hidden and reloads its data when it is shown again,
 * so the notice is dropped on the way out, before it can contradict fresh data (#29).
 */
export function useNotice() {
  const [notice, setNotice] = useState("");

  useLayoutEffect(() => {
    return () => setNotice("");
  }, []);

  return { notice, showNotice: setNotice, clearNotice: () => setNotice("") };
}
