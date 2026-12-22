"use client";

import { useEffect } from "react";
import { enterSound, setTension, type SoundWorld } from "./player";

/** Music for as long as a page of this world is open. */
export function useWorldSound(world: SoundWorld | "hall", tension = 0): void {
  useEffect(() => enterSound(world), [world]);
  useEffect(() => setTension(tension), [tension]);
}
