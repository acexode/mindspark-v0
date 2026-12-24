"use client";

import { useEffect } from "react";

/** A page opened by a form's redirect keeps the last page's scroll. These start with whose school it is, so they start there. */
export function StartAtTop() {
  // Braces matter: newer browsers return a promise from scrollTo, and an effect may only return its clean-up.
  useEffect(() => {
    void window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  return null;
}
