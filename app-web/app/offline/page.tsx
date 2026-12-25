import type { Metadata } from "next";
import { OfflineApp } from "@/features/offline/components/offline-app";
import { LOOK_SCRIPT } from "@/features/offline/look";

export const metadata: Metadata = { title: "Saved \u00b7 Mindspark", robots: { index: false } };

/**
 * The one page the offline worker keeps (docs/offline-design.md): the same for everyone, made at build time with no
 * cookie read, so nothing of a student's can ever be in it. It fills itself from the topics saved on the device.
 */
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
      <OfflineApp />
    </>
  );
}
