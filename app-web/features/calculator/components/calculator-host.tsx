"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { closeCalculator, useDesk } from "../store";

/** Loaded only when asked for. */
const CalculatorPanel = dynamic(() => import("./calculator-panel"), { ssr: false });

/** The calculator's place in the page, once for the whole app. Going to another page puts it away. */
export function CalculatorHost() {
  const { open } = useDesk();
  const path = usePathname();
  useEffect(() => closeCalculator, [path]);
  return open ? <CalculatorPanel /> : null;
}
