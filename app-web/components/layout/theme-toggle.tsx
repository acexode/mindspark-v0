"use client";

import { Moon, Sun } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

const KEY = "ms.theme";

/** Light/dark switch. The theme lives on <html data-theme>; an inline script in the root layout sets it before first paint. */
export function ThemeToggle({ className = "btn btn--ghost btn--icon btn--sm" }: { className?: string }) {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private window or blocked storage: the choice just won't persist.
    }
  }

  const Icon = theme === "dark" ? Sun : Moon;
  const label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
      <Icon size={20} aria-hidden />
    </button>
  );
}
