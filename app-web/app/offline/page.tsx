import type { Metadata } from "next";
import { OfflineApp } from "@/features/offline/components/offline-app";
import { LOOK_SCRIPT } from "@/features/offline/look";

export const metadata: Metadata = { title: "Saved \u00b7 Mindspark", robots: { index: false } };

/** The one page kept on a device. Nothing on it is about a student: what they saved is read on the device itself. */
export default function OfflinePage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
      <OfflineApp />
    </>
  );
}
