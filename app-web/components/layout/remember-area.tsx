"use client";

import { useEffect } from "react";

/** Notes which area this is, so the account page, which belongs to none, keeps the menu someone came from. Grants nothing. */
export function RememberArea({ cookie, id }: { cookie: string; id: string }) {
  useEffect(() => {
    document.cookie = `${cookie}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`;
  }, [cookie, id]);
  return null;
}
