"use client";

import { useEffect } from "react";
import CalculatorPanel from "@/features/calculator/components/calculator-panel";
import { closeCalculator, useDesk } from "@/features/calculator/store";

/**
 * The calculator, part of the page here instead of fetched when asked for as it is elsewhere (CalculatorHost): with no
 * connection there is nowhere to fetch it from. Going to another screen puts it away.
 */
export function OfflineCalculator({ address }: { address: string }) {
  const { open } = useDesk();
  useEffect(() => closeCalculator, [address]);
  return open ? <CalculatorPanel /> : null;
}
