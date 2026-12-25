"use client";

import { useSyncExternalStore } from "react";
import { deviceWord, type DeviceWord } from "@/lib/domain/offline/wording";

const never = () => () => {};
const read = (): DeviceWord => deviceWord({ userAgent: navigator.userAgent, touchPoints: navigator.maxTouchPoints });

/** "phone", "tablet", "laptop", or "device" when we can't tell (and while the server draws the page). */
export const useDeviceWord = (): DeviceWord => useSyncExternalStore(never, read, () => "device");
