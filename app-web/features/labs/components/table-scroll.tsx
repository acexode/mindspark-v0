"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowsHorizontal } from "@phosphor-icons/react";

/**
 * The table's own box. When the columns do not all fit, it slides sideways inside the box (the page never does), says so
 * in a line above, and fades the edge that has more behind it. Then it is also a stop for the keyboard, so arrow keys work.
 */
export function TableScroll({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ wide: false, left: false, right: false });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => {
      const spare = el.scrollWidth - el.clientWidth;
      const next = { wide: spare > 2, left: el.scrollLeft > 2, right: el.scrollLeft < spare - 2 };
      setEdge((now) => (now.wide === next.wide && now.left === next.left && now.right === next.right ? now : next));
    };
    look();
    const sizes = new ResizeObserver(look);
    sizes.observe(el);
    if (el.firstElementChild) sizes.observe(el.firstElementChild);
    el.addEventListener("scroll", look, { passive: true });
    return () => {
      sizes.disconnect();
      el.removeEventListener("scroll", look);
    };
  }, []);

  return (
    <div>
      {edge.wide && (
        <p className="lab-table__slide">
          <ArrowsHorizontal size={18} weight="bold" aria-hidden /> Slide sideways for more columns
        </p>
      )}
      <div className="lab-table__frame" data-left={edge.left || undefined} data-right={edge.right || undefined}>
        <div ref={box} className="lab-table__scroll" {...(edge.wide ? { tabIndex: 0, role: "region", "aria-label": "Results table, slides sideways" } : {})}>
          {children}
        </div>
      </div>
    </div>
  );
}
