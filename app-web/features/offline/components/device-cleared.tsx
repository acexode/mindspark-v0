"use client";

import { useEffect } from "react";
import { deleted } from "@/features/offline/device/forget";

/** On the page a deletion lands on: what this device kept for the account goes too. Shows nothing. */
export function DeviceCleared() {
  useEffect(() => void deleted().catch(() => {}), []);
  return null;
}
