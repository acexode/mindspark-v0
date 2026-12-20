"use client";

import { useCallback, useEffect, useState } from "react";

/** A small display preference kept in this browser (paper style, font). Not learning state. */
export function useStoredChoice<T extends string>(key: string, options: readonly T[], fallback: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(fallback);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored && (options as readonly string[]).includes(stored)) setValue(stored as T);
    } catch {
      // Storage blocked: keep the default.
    }
    // options is a constant tuple at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // The choice just won't persist.
      }
    },
    [key],
  );

  return [value, update];
}
